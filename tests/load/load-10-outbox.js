// LOAD-10: continuous order creation + inbox reads across a RabbitMQ outage/recovery drill
// (Phương án A: measures checkout latency & outbox/notification delivery lag OPEN-03 on HEAD).
import http from 'k6/http'
import { Counter } from 'k6/metrics'

import { authHeaders, discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease, unexpectedStatus } from './lib/checkout.js'
import { BASE_URL, durationSeconds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const rate = num(__ENV.RATE, 15)
const vus = num(__ENV.VUS, 100)
const phase = __ENV.PHASE || '45s'
const phaseSec = durationSeconds(phase, 45)

export const inboxReads = new Counter('inbox_reads')

const stage = (name, startSec) => ({
  executor: 'constant-arrival-rate',
  rate,
  timeUnit: '1s',
  duration: phase,
  startTime: `${startSec}s`,
  preAllocatedVUs: Math.max(10, Math.round(vus / 2)),
  maxVUs: vus,
  tags: { phase: name },
})

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    before_outage: stage('before', 0),
    during_outage: stage('outage', phaseSec),
    after_recovery: stage('recovery', 2 * phaseSec),
  },
  thresholds: {
    unexpected_status: ['count==0'],
    // Checkout must remain fast and error-free even while RabbitMQ is stopped (BR-52 / GOAL-07).
    'checkout_duration{phase:outage,step:order,outcome:success}': ['p(95)<500', 'p(99)<1000'],
    'system_error_rate{phase:outage,step:order}': ['rate<0.01'],
    'checkout_duration{phase:recovery,step:order,outcome:success}': ['p(95)<500', 'p(99)<1000'],
  },
}

export function setup() {
  return { users: loginAll(vus), catalog: discoverCatalog() }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const lines = pickDistinct(data.catalog.regular, 2).map((sku) => ({ id: sku.id, qty: 1 }))
  buyAndRelease(auth, lines)
  const inbox = http.get(`${BASE_URL}/api/notifications?limit=10`, {
    headers: authHeaders(auth),
    tags: { name: 'GET /notifications' },
  })
  if (inbox.status === 200) inboxReads.add(1)
  else if (inbox.status !== 429 && inbox.status < 500) unexpectedStatus.add(1, { step: 'inbox', status: String(inbox.status) })
}

export const handleSummary = benchSummary
