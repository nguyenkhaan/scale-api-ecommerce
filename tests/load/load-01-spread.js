// LOAD-01: separate warm-up ramp and steady-state hold window; carts of 1–3 SKUs spread over the whole catalog.
// Finds capacity, p95/p99 and the saturation point without sold-out rejections or ramp-up hiding steady-state metrics.
import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease } from './lib/checkout.js'
import { durationSeconds, num, steadyStateCheckoutThresholds, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const peak = num(__ENV.RATE, 20)
const vus = num(__ENV.VUS, 150)
const warmup = __ENV.WARMUP || '30s'
const hold = __ENV.HOLD || '2m'

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    warmup: {
      executor: 'ramping-arrival-rate',
      startRate: Math.max(1, Math.round(peak / 4)),
      timeUnit: '1s',
      preAllocatedVUs: Math.max(10, Math.round(vus / 2)),
      maxVUs: vus,
      stages: [{ duration: warmup, target: peak }],
      tags: { phase: 'warmup' },
    },
    hold: {
      executor: 'constant-arrival-rate',
      rate: peak,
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
  return { users: loginAll(vus), catalog: discoverCatalog() }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const lines = pickDistinct(data.catalog.regular, 1 + Math.floor(Math.random() * 3)).map((sku) => ({ id: sku.id, qty: 1 + Math.floor(Math.random() * 2) }))
  buyAndRelease(auth, lines)
}

export const handleSummary = benchSummary
