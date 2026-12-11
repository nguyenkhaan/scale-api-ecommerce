// LOAD-04: shoppers browsing the public catalog (list, detail, flash sales) while others check out. Compared between
// E2 (no cache) and E3 (Redis cache) to see what caching reads does to read latency, DB load and checkout latency.
import http from 'k6/http'
import { Trend } from 'k6/metrics'

import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease, classify } from './lib/checkout.js'
import { BASE_URL, checkoutThresholds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const readDuration = new Trend('read_duration', true)
const readRate = num(__ENV.READ_RATE, 100)
const orderRate = num(__ENV.RATE, 10)
const vus = num(__ENV.VUS, 100)
const hold = __ENV.HOLD || '2m'

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    browse: { executor: 'constant-arrival-rate', rate: readRate, timeUnit: '1s', duration: hold, preAllocatedVUs: 50, maxVUs: 200, exec: 'browse' },
    checkout: { executor: 'constant-arrival-rate', rate: orderRate, timeUnit: '1s', duration: hold, preAllocatedVUs: vus, maxVUs: vus, exec: 'checkout' },
  },
  thresholds: {
    ...checkoutThresholds,
    'read_duration{page:list}': ['p(95)<500'],
    'read_duration{page:detail}': ['p(95)<500'],
    'read_duration{page:flash}': ['p(95)<500'],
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
