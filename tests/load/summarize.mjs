// Builds the report tables from tests/load/results: one row per run with checkout latency, outcomes, throughput,
// oracle result and container CPU (mean / peak), so the published numbers can be regenerated from the raw files.
//   node tests/load/summarize.mjs [results dir]
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = process.argv[2] || join(import.meta.dirname, 'results')
const metric = (text, name) => text.split('\n').find((line) => line.startsWith(`${name} `)) || ''
const field = (line, key) => (new RegExp(`${key.replace(/[()]/g, '\\$&')}=([^\\s]+)`).exec(line) || [])[1] || '-'

function cpu(statsFile) {
  if (!existsSync(statsFile)) return {}
  const samples = {}
  for (const line of readFileSync(statsFile, 'utf8').split('\n')) {
    const match = /scale-api-ecommerce-([\w-]+?)-\d+ cpu=([\d.]+)%/.exec(line)
    if (match) (samples[match[1]] ??= []).push(Number(match[2]))
  }
  return Object.fromEntries(Object.entries(samples).map(([name, values]) =>
    [name, `${(values.reduce((a, b) => a + b, 0) / values.length).toFixed(0)}/${Math.max(...values).toFixed(0)}`]))
}

for (const experiment of readdirSync(root).sort()) {
  const dir = join(root, experiment)
  const runs = readdirSync(dir).filter((name) => /-\d+\.txt$/.test(name) && !name.includes('.oracle') && !name.includes('.stats')).sort()
  if (runs.length === 0) continue
  console.log(`\n### ${experiment}\n`)
  console.log('| Run | Orders/s | Checkout p50 / p95 / p99 (ms) | Outcomes | System errors | Thresholds | INV | CPU % mean/peak api1, api2, postgres |')
  console.log('|---|---|---|---|---|---|---|---|')
  for (const run of runs) {
    const text = readFileSync(join(dir, run), 'utf8')
    const ok = metric(text, 'checkout_duration{outcome:success}')
    const outcomes = text.split('\n').filter((line) => /^checkout_outcomes\{/.test(line)).map((line) => `${/outcome:(\w+)/.exec(line)?.[1]} ${field(line, 'count')}`)
    const oracleFile = join(dir, run.replace(/\.txt$/, '.oracle.txt'))
    const oracle = existsSync(oracleFile) ? (/(\d+) invariant\(s\) violated/.exec(readFileSync(oracleFile, 'utf8'))?.[1] === '0' ? 'pass' : 'FAIL') : 'not run'
    const usage = cpu(join(dir, run.replace(/\.txt$/, '.stats.txt')))
    const latency = [field(ok, 'p50'), field(ok, 'p95'), field(ok, 'p99')].map((v) => v.replace('ms', '')).join(' / ')
    console.log(`| ${run.replace(/\.txt$/, '')} | ${field(metric(text, 'orders_placed'), 'rate').replace('/s', '')} | ${latency} | ${outcomes.join(', ') || '-'} | ${field(metric(text, 'system_error_rate'), 'rate')} | ${(/^thresholds (\w+)/m.exec(text) || [])[1] || '-'} | ${oracle} | ${[usage.api1, usage.api2, usage['bench-postgres']].map((v) => v ?? '-').join(', ')} |`)
  }
}
