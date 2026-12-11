// LOAD-02: carts of 2–5 lines that always share one of a few hot SKUs, in random order, so many checkouts lock the
// same inventory rows at once. Measures lock contention for multi-line carts (PERF-01; deadlocks must stay handled).
import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease } from './lib/checkout.js'
import { checkoutThresholds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const rate = num(__ENV.RATE, 20)
const vus = num(__ENV.VUS, 150)
const hotCount = num(__ENV.HOT_SKUS, 3)

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    checkout: {
      executor: 'ramping-arrival-rate',
      startRate: Math.max(1, Math.round(rate / 4)),
      timeUnit: '1s',
      preAllocatedVUs: vus,
      maxVUs: vus,
      stages: [{ duration: __ENV.WARMUP || '30s', target: rate }, { duration: __ENV.HOLD || '2m', target: rate }],
    },
  },
  thresholds: checkoutThresholds,
}

export function setup() {
  const catalog = discoverCatalog()
  return { users: loginAll(vus), hot: catalog.regular.slice(0, hotCount), cold: catalog.regular.slice(hotCount) }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const hot = pickDistinct(data.hot, 1 + Math.floor(Math.random() * Math.min(2, data.hot.length)))
  const cold = pickDistinct(data.cold, 1 + Math.floor(Math.random() * 3))
  const lines = [...hot, ...cold].sort(() => Math.random() - 0.5).map((sku) => ({ id: sku.id, qty: 1 }))
  buyAndRelease(auth, lines)
}

export const handleSummary = benchSummary
