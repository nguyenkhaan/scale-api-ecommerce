// LOAD-02: separate warm-up and steady-state hold; carts of 2–5 lines sharing hot SKUs in random order.
// Measures lock contention for multi-line carts (PERF-01; deadlocks/lock timeouts must stay cleanly handled).
import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease } from './lib/checkout.js'
import { durationSeconds, num, steadyStateCheckoutThresholds, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const rate = num(__ENV.RATE, 20)
const vus = num(__ENV.VUS, 150)
const hotCount = num(__ENV.HOT_SKUS, 3)
const warmup = __ENV.WARMUP || '30s'
const hold = __ENV.HOLD || '2m'

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    warmup: {
      executor: 'ramping-arrival-rate',
      startRate: Math.max(1, Math.round(rate / 4)),
      timeUnit: '1s',
      preAllocatedVUs: Math.max(10, Math.round(vus / 2)),
      maxVUs: vus,
      stages: [{ duration: warmup, target: rate }],
      tags: { phase: 'warmup' },
    },
    hold: {
      executor: 'constant-arrival-rate',
      rate,
      timeUnit: '1s',
      duration: hold,
      startTime: `${durationSeconds(warmup, 30)}s`,
      preAllocatedVUs: vus,
      maxVUs: vus,
      tags: { phase: 'hold' },
    },
  },
  thresholds: steadyStateCheckoutThresholds(),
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
