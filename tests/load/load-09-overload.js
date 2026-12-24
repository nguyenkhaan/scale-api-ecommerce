// LOAD-09: normal load, then several times past capacity, then back to normal. Each phase is its own scenario so the
// summary reports it apart: how much is rejected early (429/503) while overloaded, and whether latency and errors
// return to target once the load drops (recovery). Run in E2 (no limits) and E4 (rate limit) to compare.
import { discoverCatalog, loginAll, pickDistinct } from './lib/api.js'
import { buyAndRelease } from './lib/checkout.js'
import { num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const normal = num(__ENV.RATE, 20)
const overload = num(__ENV.OVERLOAD_RATE, normal * 4)
const vus = num(__ENV.VUS, 300)
const phase = __ENV.PHASE || '1m'
const seconds = (duration) => Number(duration.replace(/s$/, '').replace(/m$/, '')) * (duration.endsWith('m') ? 60 : 1)

const stage = (name, rate, start) => ({
  executor: 'constant-arrival-rate', rate, timeUnit: '1s', duration: phase, startTime: `${start}s`,
  preAllocatedVUs: Math.round(vus / 3), maxVUs: vus, tags: { phase: name },
})

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    before: stage('before', normal, 0),
    overload: stage('overload', overload, seconds(phase)),
    after: stage('after', normal, 2 * seconds(phase)),
  },
  thresholds: {
    unexpected_status: ['count==0'],
    ...Object.fromEntries(['before', 'overload', 'after'].flatMap((name) => [
      [`checkout_duration{phase:${name},step:order,outcome:success}`, ['p(95)<500']],
      [`checkout_outcomes{phase:${name},step:order,outcome:rate_limited}`, ['count>=0']],
      [`checkout_outcomes{phase:${name},step:order,outcome:success}`, ['count>=0']],
      [`system_error_rate{phase:${name},step:order}`, ['rate<0.01']],
      // Reporting only: where the 429s land (cart and preview share the cart budget, order has the checkout budget).
      ...['cart', 'preview', 'order'].map((step) => [`checkout_outcomes{phase:${name},step:${step},outcome:rate_limited}`, ['count>=0']]),
    ])),
  },
}

export function setup() {
  // One account per VU id across the three phases, so a phase that overruns never shares a cart with the next.
  return { users: loginAll(3 * vus), catalog: discoverCatalog() }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  buyAndRelease(auth, pickDistinct(data.catalog.regular, 1 + Math.floor(Math.random() * 2)).map((sku) => ({ id: sku.id, qty: 1 })))
}

export const handleSummary = benchSummary
