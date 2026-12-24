// LOAD-05: retries with the same idempotency key, including after a deliberately dropped first response (the server
// may already have committed) and, behind NGINX with 2 instances, on another instance. Every key must end with one
// order: the retry and a second replay must return the same order id; the oracle (INV-05) re-checks it in the DB.
import http from 'k6/http'
import { check } from 'k6'

import { authHeaders, discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { placeOrder, prepareOrder, releaseOrder, replayMismatch } from './lib/checkout.js'
import { BASE_URL, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const vus = num(__ENV.VUS, 50)

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: { retry: { executor: 'constant-vus', vus, duration: __ENV.HOLD || '1m' } },
  thresholds: {
    replay_mismatch: ['count==0'],
    unexpected_status: ['count==0'],
    'system_error_rate{step:order}': ['rate<0.01'],
    'checkout_duration{step:order,outcome:success}': ['p(95)<500', 'p(99)<1000'],
    'checkout_outcomes{step:order,outcome:dropped}': ['count>=0'],
    'checkout_outcomes{step:order,outcome:success}': ['count>=0'],
  },
}

export function setup() {
  return { users: loginAll(vus), catalog: discoverCatalog() }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const lines = pickDistinct(data.catalog.regular, 2).map((sku) => ({ id: sku.id, qty: 1 }))
  const body = prepareOrder(auth, lines)
  if (!body) return releaseOrder(auth, null, lines)
  // A 1 ms client timeout drops the first reply on purpose; placeOrder then retries with the same key.
  const placed = placeOrder(auth, body, { firstTimeout: __ENV.DROP_FIRST === 'false' ? undefined : '1ms' })
  if (placed.outcome === 'success') {
    const replay = http.post(`${BASE_URL}/api/orders`, JSON.stringify(body), { headers: authHeaders(auth, { 'Idempotency-Key': placed.key }), tags: { name: 'POST /orders (replay)' } })
    const same = check(replay, {
      'replay returns the same order': (r) => r.status === 201 && r.json('id') === placed.orderId,
      'replay is marked as replayed': (r) => r.headers['Idempotency-Replayed'] === 'true',
    })
    if (!same) replayMismatch.add(1)
  }
  releaseOrder(auth, placed.orderId, lines)
}

export const handleSummary = benchSummary
