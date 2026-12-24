// LOAD-08: steady browse + checkout traffic designed to run across a dependency fault drill
// (API pod/container restart, Redis outage, or worker restart via scripts/run-fault-drill.sh).
import http from 'k6/http'
import { Trend } from 'k6/metrics'

import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease, classify } from './lib/checkout.js'
import { BASE_URL, durationSeconds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const readDuration = new Trend('read_duration', true)
const readRate = num(__ENV.READ_RATE, 40)
const orderRate = num(__ENV.RATE, 10)
const vus = num(__ENV.VUS, 80)
const phase = __ENV.PHASE || '45s'
const phaseSec = durationSeconds(phase, 45)

const makeStage = (name, rate, exec, startSec, maxVUs) => ({
  executor: 'constant-arrival-rate',
  rate,
  timeUnit: '1s',
  duration: phase,
  startTime: `${startSec}s`,
  preAllocatedVUs: Math.max(10, Math.round(maxVUs / 2)),
  maxVUs,
  exec,
  tags: { phase: name },
})

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    browse_before: makeStage('before', readRate, 'browse', 0, 80),
    checkout_before: makeStage('before', orderRate, 'checkout', 0, vus),
    browse_fault: makeStage('fault', readRate, 'browse', phaseSec, 80),
    checkout_fault: makeStage('fault', orderRate, 'checkout', phaseSec, vus),
    browse_recovery: makeStage('recovery', readRate, 'browse', 2 * phaseSec, 80),
    checkout_recovery: makeStage('recovery', orderRate, 'checkout', 2 * phaseSec, vus),
  },
  thresholds: {
    unexpected_status: ['count==0'],
    'checkout_duration{phase:recovery,step:order,outcome:success}': ['p(95)<500'],
    'system_error_rate{phase:recovery,step:order}': ['rate<0.01'],
  },
}

export function setup() {
  return { users: loginAll(80 + vus), catalog: discoverCatalog() }
}

export function browse(data) {
  const res = http.get(`${BASE_URL}/api/products?limit=20`, { tags: { name: 'GET /products' } })
  readDuration.add(res.timings.duration, { page: 'list', outcome: res.status === 200 ? 'ok' : classify(res) })
}

export function checkout(data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const lines = pickDistinct(data.catalog.regular, 2).map((sku) => ({ id: sku.id, qty: 1 }))
  buyAndRelease(auth, lines)
}

export const handleSummary = benchSummary
