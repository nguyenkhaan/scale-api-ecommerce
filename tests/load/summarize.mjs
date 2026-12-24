// Builds the report tables from tests/load/results: one row per run plus a per-experiment aggregate
// (median and min-max over VALID runs only). Supports both new .json/.manifest.json artifacts and legacy .txt files.
//   node tests/load/summarize.mjs [results dir]
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'

export function parseStatsFile(statsFile) {
  if (!existsSync(statsFile)) return {}
  const samples = {}
  for (const line of readFileSync(statsFile, 'utf8').split('\n')) {
    // Supports any Compose project prefix: <project>-<service>-<replica> or <project>_<service>_<replica>.
    const match = /^[\w-]+?[-_](api1|api2|bench-postgres|redis|bench-rabbitmq|nginx|bench-worker|outbox-publisher|notification-worker)[-_]\d+\s+cpu=([\d.]+)%/.exec(line.trim())
    if (match) (samples[match[1]] ??= []).push(Number(match[2]))
  }
  return Object.fromEntries(Object.entries(samples).map(([name, values]) =>
    [name, `${(values.reduce((a, b) => a + b, 0) / values.length).toFixed(0)}/${Math.max(...values).toFixed(0)}`]))
}

export function median(values) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

export function extractRunMetrics(dir, runTxtName) {
  const base = runTxtName.replace(/\.txt$/, '')
  const txtPath = join(dir, runTxtName)
  const jsonPath = join(dir, `${base}.json`)
  const manifestPath = join(dir, `${base}.manifest.json`)
  const oraclePath = join(dir, `${base}.oracle.txt`)
  const statsPath = join(dir, `${base}.stats.txt`)

  const text = existsSync(txtPath) ? readFileSync(txtPath, 'utf8') : ''
  const json = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) : null
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null

  const metricLine = (name) => text.split('\n').find((line) => line.startsWith(`${name} `)) || ''
  const field = (line, key) => (new RegExp(`${key.replace(/[()]/g, '\\$&')}=([^\\s]+)`).exec(line) || [])[1] || '-'

  // Prefer steady-state hold + step:order, then step:order, then legacy outcome:success.
  const pickDuration = () => {
    if (json?.metrics) {
      const m = json.metrics['checkout_duration{phase:hold,step:order,outcome:success}']
        ?? json.metrics['checkout_duration{step:order,outcome:success}']
        ?? json.metrics['checkout_duration{outcome:success}']
      if (m?.values) {
        return { p50: m.values.med, p95: m.values['p(95)'], p99: m.values['p(99)'] }
      }
    }
    const line = metricLine('checkout_duration{phase:hold,step:order,outcome:success}')
      || metricLine('checkout_duration{step:order,outcome:success}')
      || metricLine('checkout_duration{outcome:success}')
    const numOrNull = (raw) => {
      const n = Number(String(raw).replace('ms', ''))
      return Number.isFinite(n) ? n : null
    }
    return { p50: numOrNull(field(line, 'p50')), p95: numOrNull(field(line, 'p95')), p99: numOrNull(field(line, 'p99')) }
  }

  const dur = pickDuration()
  const createdRate = json?.metrics?.orders_created?.values?.rate
    ?? json?.metrics?.orders_placed?.values?.rate
    ?? (Number(field(metricLine('orders_created') || metricLine('orders_placed'), 'rate').replace('/s', '')) || null)
  const replayedCount = json?.metrics?.orders_replayed?.values?.count ?? 0
  const droppedIterations = json?.metrics?.dropped_iterations?.values?.count ?? 0
  const unexpectedCount = json?.metrics?.unexpected_status?.values?.count ?? 0
  const sysErrRate = json?.metrics?.['system_error_rate{step:order}']?.values?.rate
    ?? json?.metrics?.system_error_rate?.values?.rate
    ?? null

  const oracle = existsSync(oraclePath)
    ? (/(\d+) invariant\(s\) violated/.exec(readFileSync(oraclePath, 'utf8'))?.[1] === '0' ? 'pass' : 'FAIL')
    : 'not run'

  const valid = manifest ? Boolean(manifest.valid) && oracle === 'pass' && unexpectedCount === 0 : (oracle === 'pass' && unexpectedCount === 0)
  const usage = parseStatsFile(statsPath)

  return {
    run: base,
    createdRate,
    replayedCount,
    droppedIterations,
    unexpectedCount,
    p50: dur.p50,
    p95: dur.p95,
    p99: dur.p99,
    sysErrRate,
    oracle,
    valid,
    dbOrders: manifest?.db_orders_count ?? null,
    cpu: [usage.api1, usage.api2, usage['bench-postgres']].map((v) => v ?? '-').join(', '),
  }
}

export function summarizeExperiment(rows) {
  const validRows = rows.filter((r) => r.valid)
  const p95s = validRows.map((r) => r.p95).filter((v) => typeof v === 'number')
  const p99s = validRows.map((r) => r.p99).filter((v) => typeof v === 'number')
  const rates = validRows.map((r) => r.createdRate).filter((v) => typeof v === 'number')
  return {
    totalRuns: rows.length,
    validRuns: validRows.length,
    p95Median: median(p95s),
    p95Min: p95s.length ? Math.min(...p95s) : null,
    p95Max: p95s.length ? Math.max(...p95s) : null,
    p99Median: median(p99s),
    rateMedian: median(rates),
  }
}

function fmtNum(v, digits = 1) {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(digits) : '-'
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv[2] || join(import.meta.dirname, 'results')
  if (!existsSync(root)) {
    console.error(`results directory not found: ${root}`)
    process.exit(1)
  }
  for (const experiment of readdirSync(root).sort()) {
    const dir = join(root, experiment)
    if (!statSync(dir).isDirectory()) continue
    const runs = readdirSync(dir)
      .filter((name) => /-\d+\.txt$/.test(name) && !name.includes('.oracle') && !name.includes('.pre-oracle') && !name.includes('.stats'))
      .sort()
    if (runs.length === 0) continue
    const rows = runs.map((run) => extractRunMetrics(dir, run))
    console.log(`\n### ${experiment}\n`)
    console.log('| Run | Created/s | Replays | Dropped | Unexpected | Order p50 / p95 / p99 (ms) | Sys err | INV | Valid | CPU % mean/peak api1, api2, postgres |')
    console.log('|---|---|---|---|---|---|---|---|---|---|')
    for (const r of rows) {
      const lat = [fmtNum(r.p50), fmtNum(r.p95), fmtNum(r.p99)].join(' / ')
      const errStr = typeof r.sysErrRate === 'number' ? `${(r.sysErrRate * 100).toFixed(2)}%` : '-'
      console.log(`| ${r.run} | ${fmtNum(r.createdRate, 2)} | ${r.replayedCount} | ${r.droppedIterations} | ${r.unexpectedCount} | ${lat} | ${errStr} | ${r.oracle} | ${r.valid ? 'yes' : 'INVALID'} | ${r.cpu} |`)
    }
    const agg = summarizeExperiment(rows)
    console.log(`\n> Valid runs: ${agg.validRuns}/${agg.totalRuns} · Median p95: ${fmtNum(agg.p95Median)} ms (min–max: ${fmtNum(agg.p95Min)}–${fmtNum(agg.p95Max)} ms) · Median p99: ${fmtNum(agg.p99Median)} ms · Median created/s: ${fmtNum(agg.rateMedian, 2)}\n`)
  }
}
