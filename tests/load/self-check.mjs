// Self-check for k6 benchmark helpers and summarizer (R10): run with `node tests/load/self-check.mjs`.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { classify, isReplayedResponse } from './lib/classify.js'
import { extractRunMetrics, median, parseStatsFile, summarizeExperiment } from './summarize.mjs'

const res = (status, body = {}, headers = {}) => ({
  status,
  headers,
  json: (key) => (key ? body[key] : body),
})

// 1. classify() strictly separates unexpected HTTP statuses from valid business rejections.
assert.equal(classify(res(201)), 'success')
assert.equal(classify(res(0)), 'timeout')
assert.equal(classify(res(429)), 'rate_limited')
assert.equal(classify(res(503, { code: 'SERVICE_UNAVAILABLE' })), 'system_error')
assert.equal(classify(res(409, { code: 'IDEMPOTENCY_IN_PROGRESS' })), 'in_progress')
assert.equal(classify(res(409, { code: 'OUT_OF_STOCK' })), 'business_rejection')
assert.equal(classify(res(409, { code: 'SALE_QUOTA_EXCEEDED' })), 'business_rejection')
assert.equal(classify(res(401, { code: 'UNAUTHENTICATED' })), 'unexpected_status')
assert.equal(classify(res(403, { code: 'FORBIDDEN' })), 'unexpected_status')
assert.equal(classify(res(404, { code: 'NOT_FOUND' })), 'unexpected_status')
assert.equal(classify(res(409, { code: 'UNKNOWN_CODE' })), 'unexpected_status')

// 2. Idempotency-Replayed header detection (case-insensitive).
assert.equal(isReplayedResponse(res(201, {}, { 'Idempotency-Replayed': 'true' })), true)
assert.equal(isReplayedResponse(res(201, {}, { 'idempotency-replayed': 'TRUE' })), true)
assert.equal(isReplayedResponse(res(201, {}, { 'Idempotency-Replayed': 'false' })), false)

// 3. summarize.mjs handles arbitrary Compose project names, step:order metrics, dropped_iterations, and excludes invalid runs.
const dir = mkdtempSync(join(tmpdir(), 'scalingapi-r10-'))
try {
  writeFileSync(join(dir, 'load-01-1.txt'), 'thresholds passed\n')
  writeFileSync(join(dir, 'load-01-1.oracle.txt'), '0 invariant(s) violated\n')
  writeFileSync(join(dir, 'load-01-1.manifest.json'), JSON.stringify({ valid: true, db_orders_count: 100 }))
  writeFileSync(join(dir, 'load-01-1.stats.txt'), 'customproj-api1-1 cpu=40.0% mem=100MiB\ncustomproj-bench-postgres-1 cpu=150.0% mem=300MiB\n')
  writeFileSync(join(dir, 'load-01-1.json'), JSON.stringify({
    metrics: {
      'checkout_duration{phase:hold,step:order,outcome:success}': { values: { med: 50, 'p(95)': 180, 'p(99)': 230 } },
      orders_created: { values: { count: 100, rate: 25.0 } },
      orders_replayed: { values: { count: 2 } },
      dropped_iterations: { values: { count: 3 } },
      unexpected_status: { values: { count: 0 } },
      'system_error_rate{step:order}': { values: { rate: 0 } },
    },
  }))

  // Second run fails oracle -> must be marked INVALID and excluded from aggregate median.
  writeFileSync(join(dir, 'load-01-2.txt'), 'thresholds failed\n')
  writeFileSync(join(dir, 'load-01-2.oracle.txt'), '1 invariant(s) violated\n')
  writeFileSync(join(dir, 'load-01-2.manifest.json'), JSON.stringify({ valid: false, db_orders_count: 10 }))
  writeFileSync(join(dir, 'load-01-2.json'), JSON.stringify({
    metrics: {
      'checkout_duration{phase:hold,step:order,outcome:success}': { values: { med: 900, 'p(95)': 2000, 'p(99)': 3000 } },
      orders_created: { values: { count: 10, rate: 2.0 } },
      unexpected_status: { values: { count: 0 } },
    },
  }))

  const stats = parseStatsFile(join(dir, 'load-01-1.stats.txt'))
  assert.equal(stats.api1, '40/40')
  assert.equal(stats['bench-postgres'], '150/150')

  const r1 = extractRunMetrics(dir, 'load-01-1.txt')
  const r2 = extractRunMetrics(dir, 'load-01-2.txt')
  assert.equal(r1.valid, true)
  assert.equal(r1.droppedIterations, 3)
  assert.equal(r1.replayedCount, 2)
  assert.equal(r2.valid, false)

  const agg = summarizeExperiment([r1, r2])
  assert.equal(agg.validRuns, 1)
  assert.equal(agg.totalRuns, 2)
  assert.equal(agg.p95Median, 180)
  assert.equal(median([10, 30, 20]), 20)
  assert.equal(median([10, 20, 30, 40]), 25)
} finally {
  rmSync(dir, { recursive: true, force: true })
}

console.log('R10 benchmark tooling self-check: ALL PASSED')
