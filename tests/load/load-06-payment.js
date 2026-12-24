// LOAD-06: exercises payment sessions and simulator callbacks under load: succeeded, duplicate succeeded,
// definite failed, and out-of-order failed-after-succeeded. Verify INV-01..12 afterwards (TEST-11, 12, 18).
import http from 'k6/http'
import { Counter } from 'k6/metrics'

import { authHeaders, discoverCatalog, loginAdmin, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease, unexpectedStatus } from './lib/checkout.js'
import { BASE_URL, checkoutThresholds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const rate = num(__ENV.RATE, 10)
const vus = num(__ENV.VUS, 80)
const hold = __ENV.HOLD || '1m'

export const paymentSessionsOpened = new Counter('payment_sessions_opened')
export const paymentEventsScheduled = new Counter('payment_events_scheduled')

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    payment_mix: {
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
    payment_sessions_opened: ['count>0'],
    payment_events_scheduled: ['count>0'],
  },
}

export function setup() {
  return { admin: loginAdmin(), users: loginAll(vus), catalog: discoverCatalog() }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const lines = pickDistinct(data.catalog.regular, 1 + Math.floor(Math.random() * 2)).map((sku) => ({ id: sku.id, qty: 1 }))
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
  paymentSessionsOpened.add(1)
  const sessionID = sessionRes.json('id')
  const adminHeaders = authHeaders(data.admin)

  const roll = Math.random()
  if (roll < 0.5) {
    // Succeeded (half with repeat_count=2 to test duplicate callback delivery).
    const repeat = roll < 0.25 ? 2 : 1
    const ev = http.post(`${BASE_URL}/api/payment-simulator/events`, JSON.stringify({
      payment_session_id: sessionID,
      event_type: 'succeeded',
      delay_ms: 0,
      repeat_count: repeat,
    }), { headers: adminHeaders, tags: { name: 'POST /payment-simulator/events' } })
    if (ev.status === 202) paymentEventsScheduled.add(1)
    else unexpectedStatus.add(1, { step: 'payment_event', status: String(ev.status) })
  } else if (roll < 0.75) {
    // Definite failure -> releases reservations once.
    const ev = http.post(`${BASE_URL}/api/payment-simulator/events`, JSON.stringify({
      payment_session_id: sessionID,
      event_type: 'failed',
      delay_ms: 0,
      repeat_count: 1,
    }), { headers: adminHeaders, tags: { name: 'POST /payment-simulator/events' } })
    if (ev.status === 202) paymentEventsScheduled.add(1)
    else unexpectedStatus.add(1, { step: 'payment_event', status: String(ev.status) })
  } else {
    // Out-of-order: succeeded immediately + delayed failed -> order must stay confirmed.
    const responses = http.batch([
      ['POST', `${BASE_URL}/api/payment-simulator/events`, JSON.stringify({ payment_session_id: sessionID, event_type: 'succeeded', delay_ms: 0, repeat_count: 1 }), { headers: adminHeaders, tags: { name: 'POST /payment-simulator/events' } }],
      ['POST', `${BASE_URL}/api/payment-simulator/events`, JSON.stringify({ payment_session_id: sessionID, event_type: 'failed', delay_ms: 200, repeat_count: 1 }), { headers: adminHeaders, tags: { name: 'POST /payment-simulator/events' } }],
    ])
    for (const r of responses) {
      if (r.status === 202) paymentEventsScheduled.add(1)
      else unexpectedStatus.add(1, { step: 'payment_event', status: String(r.status) })
    }
  }

  for (const line of lines) {
    http.del(`${BASE_URL}/api/cart/items/${line.id}`, null, { headers: authHeaders(auth), tags: { name: 'DELETE /cart/items/:sku' } })
  }
}

export const handleSummary = benchSummary
