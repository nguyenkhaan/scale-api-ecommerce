// DEC-15 workload: places unpaid orders at reference rate WITHOUT cancelling them, preserving the real
// 5-minute payment deadline. After HOLD + 5m35s, run `scripts/verify-dec15-expiry.sh` to measure per-reservation
// release latency (orders.expires_at -> inventory_reservations.released_at) and check >= 95% within 30 seconds.
import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease } from './lib/checkout.js'
import { checkoutThresholds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const rate = num(__ENV.RATE, 15)
const vus = num(__ENV.VUS, 100)
const hold = __ENV.HOLD || '1m'

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    unpaid_orders: {
      executor: 'constant-arrival-rate',
      rate,
      timeUnit: '1s',
      duration: hold,
      preAllocatedVUs: Math.max(10, Math.round(vus / 2)),
      maxVUs: vus,
      tags: { phase: 'hold' },
    },
  },
  thresholds: checkoutThresholds,
}

export function setup() {
  return { users: loginAll(vus), catalog: discoverCatalog() }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const lines = pickDistinct(data.catalog.regular, 1 + Math.floor(Math.random() * 2)).map((sku) => ({ id: sku.id, qty: 1 }))
  buyAndRelease(auth, lines, { keep: true })
}

export const handleSummary = benchSummary
