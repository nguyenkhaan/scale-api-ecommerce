// LOAD-01: arrival rate rising to a plateau, carts of 1–3 SKUs spread over the whole catalog, stock never runs out.
// Finds capacity, p95/p99 and the saturation point without sold-out rejections hiding the result.
import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease } from './lib/checkout.js'
import { checkoutThresholds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const peak = num(__ENV.RATE, 20)
const vus = num(__ENV.VUS, 150)

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    checkout: {
      executor: 'ramping-arrival-rate',
      startRate: Math.max(1, Math.round(peak / 4)),
      timeUnit: '1s',
      preAllocatedVUs: vus,
      maxVUs: vus,
      stages: [
        { duration: __ENV.WARMUP || '30s', target: peak },
        { duration: __ENV.HOLD || '2m', target: peak },
      ],
    },
  },
  thresholds: checkoutThresholds,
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
