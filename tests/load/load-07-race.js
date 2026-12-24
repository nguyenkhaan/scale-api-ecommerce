// LOAD-07: races customer cancel against simulator payment confirmation on the same order.
// Exactly one terminal transition must win per order; INV-06..08 and INV-12 verify no double settlement.
import http from 'k6/http'
import { Counter } from 'k6/metrics'

import { authHeaders, discoverCatalog, loginAdmin, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease, unexpectedStatus } from './lib/checkout.js'
import { BASE_URL, checkoutThresholds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const rate = num(__ENV.RATE, 8)
const vus = num(__ENV.VUS, 60)
const hold = __ENV.HOLD || '1m'

export const raceAttempts = new Counter('race_attempts')
export const raceCancelReturned200 = new Counter('race_cancel_200')
export const raceCancelReturned409 = new Counter('race_cancel_409')

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    lifecycle_race: {
      executor: 'constant-arrival-rate',
      rate,
      timeUnit: '1s',
      duration: hold,
      preAllocatedVUs: Math.max(10, Math.round(vus / 2)),
      maxVUs: vus,
      tags: { phase: 'hold' },
    },
  },
  thresholds: {
    ...checkoutThresholds,
    race_attempts: ['count>0'],
  },
}

export function setup() {
  return { admin: loginAdmin(), users: loginAll(vus), catalog: discoverCatalog() }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const lines = pickDistinct(data.catalog.regular, 2).map((sku) => ({ id: sku.id, qty: 1 }))
  const placed = buyAndRelease(auth, lines, { keep: true })
  if (!placed?.orderId) return

  const sessionRes = http.post(`${BASE_URL}/api/orders/${placed.orderId}/payment-session`, null, {
    headers: authHeaders(auth),
    tags: { name: 'POST /orders/:id/payment-session' },
  })
  if (sessionRes.status !== 200 && sessionRes.status !== 201) {
    unexpectedStatus.add(1, { step: 'payment_session', status: String(sessionRes.status) })
    return
  }
  const sessionID = sessionRes.json('id')
  raceAttempts.add(1)

  const [cancelRes, simRes] = http.batch([
    ['POST', `${BASE_URL}/api/orders/${placed.orderId}/cancel`, null, { headers: authHeaders(auth), tags: { name: 'POST /orders/:id/cancel' } }],
    ['POST', `${BASE_URL}/api/payment-simulator/events`, JSON.stringify({ payment_session_id: sessionID, event_type: 'succeeded', delay_ms: 0, repeat_count: 1 }), { headers: authHeaders(data.admin), tags: { name: 'POST /payment-simulator/events' } }],
  ])

  if (cancelRes.status === 200) raceCancelReturned200.add(1)
  else if (cancelRes.status === 409) raceCancelReturned409.add(1)
  else if (cancelRes.status !== 429 && cancelRes.status < 500) unexpectedStatus.add(1, { step: 'cancel_race', status: String(cancelRes.status) })

  if (simRes.status !== 202 && simRes.status !== 429 && simRes.status < 500) {
    unexpectedStatus.add(1, { step: 'sim_race', status: String(simRes.status) })
  }

  for (const line of lines) {
    http.del(`${BASE_URL}/api/cart/items/${line.id}`, null, { headers: authHeaders(auth), tags: { name: 'DELETE /cart/items/:sku' } })
  }
}

export const handleSummary = benchSummary
