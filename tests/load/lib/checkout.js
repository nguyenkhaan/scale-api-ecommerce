import http from 'k6/http'
import { sleep } from 'k6'
import { Counter, Rate, Trend } from 'k6/metrics'

import { authHeaders } from './api.js'
import { classify, headerValue, isReplayedResponse, problemCode } from './classify.js'
import { BASE_URL, recipient } from './config.js'

export { classify, isReplayedResponse, problemCode }

// Every POST /orders attempt, by outcome and step: keeps cart/preview errors strictly apart from order placement.
export const checkoutDuration = new Trend('checkout_duration', true)
export const checkoutOutcomes = new Counter('checkout_outcomes')
export const systemErrorRate = new Rate('system_error_rate')
export const replayMismatch = new Counter('replay_mismatch')
export const ordersPlaced = new Counter('orders_placed')
export const ordersCreated = new Counter('orders_created')
export const ordersReplayed = new Counter('orders_replayed')
export const unexpectedStatus = new Counter('unexpected_status')

const retryable = new Set(['timeout', 'system_error', 'rate_limited', 'in_progress'])

function record(res, outcome, step) {
  checkoutDuration.add(res.timings.duration, { outcome, step })
  checkoutOutcomes.add(1, { outcome, step })
  systemErrorRate.add(outcome === 'system_error' || outcome === 'timeout', { step })
  if (outcome === 'unexpected_status') unexpectedStatus.add(1, { step, status: String(res.status) })
}

/** Puts the lines in the cart, previews them and returns the request body POST /orders would send, or null if rejected. */
export function prepareOrder(auth, lines) {
  const headers = authHeaders(auth)
  for (const line of lines) {
    const body = { quantity: line.qty, price_source: line.flashSaleItemId ? 'flash_sale' : 'regular', flash_sale_item_id: line.flashSaleItemId ?? null }
    const res = http.put(`${BASE_URL}/api/cart/items/${line.id}`, JSON.stringify(body), { headers, tags: { name: 'PUT /cart/items/:sku' } })
    if (res.status !== 200) { record(res, classify(res), 'cart'); return null }
  }
  const cart = http.get(`${BASE_URL}/api/cart`, { headers, tags: { name: 'GET /cart' } })
  if (cart.status !== 200) { record(cart, classify(cart), 'cart'); return null }
  const wanted = new Set(lines.map((line) => line.id))
  const items = cart.json('items').filter((item) => wanted.has(item.sku_id)).map((item) => ({ cart_item_id: item.id, version: item.version }))
  const preview = http.post(`${BASE_URL}/api/checkout/preview`, JSON.stringify({ items }), { headers, tags: { name: 'POST /checkout/preview' } })
  if (preview.status !== 200) { record(preview, classify(preview), 'preview'); return null }
  return { lines: preview.json('lines'), currency: 'VND', expected_total: preview.json('total_amount'), recipient }
}

/**
 * Places the order with one idempotency key and retries only with that key (never a new one) while the outcome is
 * unknown. `firstTimeout` lets LOAD-05 drop the first response on purpose to imitate a lost reply after commit.
 */
export function placeOrder(auth, body, { firstTimeout } = {}) {
  const key = crypto.randomUUID()
  const params = (timeout) => ({ headers: authHeaders(auth, { 'Idempotency-Key': key }), tags: { name: 'POST /orders' }, timeout: timeout || '30s' })
  let res
  let outcome
  for (let attempt = 0; attempt < 4; attempt++) {
    res = http.post(`${BASE_URL}/api/orders`, JSON.stringify(body), params(attempt === 0 ? firstTimeout : undefined))
    outcome = classify(res)
    // A reply LOAD-05 dropped on purpose is not a system error; it is what the same-key retry has to recover from.
    record(res, attempt === 0 && firstTimeout && outcome === 'timeout' ? 'dropped' : outcome, 'order')
    if (!retryable.has(outcome)) break
    sleep(Number(headerValue(res, 'Retry-After')) || 0.5)
  }
  let replayed = false
  if (outcome === 'success') {
    replayed = isReplayedResponse(res)
    ordersPlaced.add(1)
    if (replayed) ordersReplayed.add(1)
    else ordersCreated.add(1)
  }
  return { key, res, outcome, replayed, orderId: outcome === 'success' ? res.json('id') : null }
}

/** Cancels the order and empties the lines it used, so stock goes back and the cart never fills up (20-line cap). */
export function releaseOrder(auth, orderId, lines) {
  const headers = authHeaders(auth)
  if (orderId) http.post(`${BASE_URL}/api/orders/${orderId}/cancel`, null, { headers, tags: { name: 'POST /orders/:id/cancel' } })
  // A rate-limited delete is retried after Retry-After like a real client would; otherwise the line stays and the
  // account's cart fills up to its 20-line cap, which then shows up as 422 on later iterations (LOAD-09 on E4).
  for (const line of lines) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = http.del(`${BASE_URL}/api/cart/items/${line.id}`, null, { headers, tags: { name: 'DELETE /cart/items/:sku' } })
      if (res.status !== 429) break
      sleep(Number(headerValue(res, 'Retry-After')) || 1)
    }
  }
}

/** The common journey: cart, preview, order, then release. Returns the placement result (null when rejected before it). */
export function buyAndRelease(auth, lines, options = {}) {
  const body = prepareOrder(auth, lines)
  if (!body) { releaseOrder(auth, null, lines); return null }
  const placed = placeOrder(auth, body, options)
  if (options.keep !== true) releaseOrder(auth, placed.orderId, lines)
  return placed
}
