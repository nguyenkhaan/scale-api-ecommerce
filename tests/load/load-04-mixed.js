// LOAD-04: shoppers browsing the public catalog while others check out, with an explicit warm-up phase separated
// from the steady-state hold window so cold-cache misses do not skew steady-state E2 vs E3 comparisons.
import http from 'k6/http'
import { Trend } from 'k6/metrics'

import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease, classify } from './lib/checkout.js'
import { BASE_URL, durationSeconds, num, steadyStateCheckoutThresholds, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const readDuration = new Trend('read_duration', true)
const readRate = num(__ENV.READ_RATE, 100)
const orderRate = num(__ENV.RATE, 10)
const vus = num(__ENV.VUS, 100)
const warmup = __ENV.WARMUP || '20s'
const hold = __ENV.HOLD || '2m'
const holdStart = `${durationSeconds(warmup, 20)}s`

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    browse_warmup: { executor: 'constant-arrival-rate', rate: readRate, timeUnit: '1s', duration: warmup, preAllocatedVUs: 50, maxVUs: 200, exec: 'browse', tags: { phase: 'warmup' } },
    checkout_warmup: { executor: 'constant-arrival-rate', rate: orderRate, timeUnit: '1s', duration: warmup, preAllocatedVUs: vus, maxVUs: vus, exec: 'checkout', tags: { phase: 'warmup' } },
    browse: { executor: 'constant-arrival-rate', rate: readRate, timeUnit: '1s', duration: hold, startTime: holdStart, preAllocatedVUs: 50, maxVUs: 200, exec: 'browse', tags: { phase: 'hold' } },
    checkout: { executor: 'constant-arrival-rate', rate: orderRate, timeUnit: '1s', duration: hold, startTime: holdStart, preAllocatedVUs: vus, maxVUs: vus, exec: 'checkout', tags: { phase: 'hold' } },
  },
  thresholds: {
    ...steadyStateCheckoutThresholds(),
    'read_duration{phase:hold,page:list}': ['p(95)<500'],
    'read_duration{phase:hold,page:detail}': ['p(95)<500'],
    'read_duration{phase:hold,page:flash}': ['p(95)<500'],
  },
}

export function setup() {
  // Browse VUs take ids too, so log in enough users that every checkout VU id maps to its own account.
  return { users: loginAll(200 + vus), catalog: discoverCatalog() }
}

export function browse(data) {
  const roll = Math.random()
  let page = 'list'
  let res
  if (roll < 0.4) {
    res = http.get(`${BASE_URL}/api/products?limit=20`, { tags: { name: 'GET /products' } })
  } else if (roll < 0.85) {
    page = 'detail'
    const sku = data.catalog.regular[Math.floor(Math.random() * data.catalog.regular.length)]
    res = http.get(`${BASE_URL}/api/products/${sku.productId}`, { tags: { name: 'GET /products/:id' } })
  } else {
    page = 'flash'
    res = http.get(`${BASE_URL}/api/flash-sales`, { tags: { name: 'GET /flash-sales' } })
  }
  readDuration.add(res.timings.duration, { page, outcome: res.status === 200 ? 'ok' : classify(res) })
}

export function checkout(data) {
  const users = data.users
  const auth = users[(__VU - 1) % users.length]
  buyAndRelease(auth, pickDistinct(data.catalog.regular, 1 + Math.floor(Math.random() * 2)).map((sku) => ({ id: sku.id, qty: 1 })))
}

export const handleSummary = benchSummary
