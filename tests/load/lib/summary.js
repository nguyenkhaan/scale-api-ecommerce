import { LABEL } from './config.js'

const pick = (data, name) => data.metrics[name]?.values

/**
 * Writes the full k6 summary to /results/<LABEL>.json and prints the figures the report uses: checkout latency by
 * step/outcome, outcome counts, created vs replayed orders, dropped iterations, error rates and request throughput.
 * No remote jslib, so runs work offline.
 */
export function benchSummary(data) {
  const lines = [`label ${LABEL}`]
  for (const [name, metric] of Object.entries(data.metrics).sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^(checkout_duration|checkout_outcomes|system_error_rate|replay_mismatch|orders_placed|orders_created|orders_replayed|unexpected_status|dropped_iterations|http_reqs|http_req_failed|http_req_duration|read_duration|iterations)/.test(name)) continue
    const v = metric.values
    const shown = metric.type === 'trend'
      ? `p50=${fmt(v.med)} p95=${fmt(v['p(95)'])} p99=${fmt(v['p(99)'])} max=${fmt(v.max)} n=${v.count ?? '-'}`
      : metric.type === 'rate' ? `rate=${(v.rate * 100).toFixed(2)}%` : `count=${v.count} rate=${v.rate?.toFixed(2)}/s`
    lines.push(`${name.padEnd(74)} ${shown}`)
  }
  const reqs = pick(data, 'http_reqs')
  if (reqs) lines.push(`throughput ${reqs.rate.toFixed(1)} req/s over ${(data.state.testRunDurationMs / 1000).toFixed(0)} s`)
  return { stdout: `${lines.join('\n')}\n`, [`/results/${LABEL}.json`]: JSON.stringify(data, null, 1) }
}

function fmt(ms) {
  return ms === undefined ? '-' : `${ms.toFixed(1)}ms`
}
