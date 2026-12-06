// LOAD-03: a flash sale whose stock and quota are scarce, with more buyers than suất. Orders are kept (not cancelled)
// so the quota really runs out; the oracle afterwards proves nothing was oversold and every rejection was whole.
import { discoverCatalog, loginAll } from './lib/api.js'
import { buyAndRelease } from './lib/checkout.js'
import { checkoutThresholds, num, summaryTrendStats } from './lib/config.js'
import { benchSummary } from './lib/summary.js'

const vus = num(__ENV.VUS, 200)

export const options = {
  setupTimeout: '10m',
  summaryTrendStats,
  scenarios: {
    rush: { executor: 'constant-vus', vus, duration: __ENV.HOLD || '1m' },
  },
  thresholds: checkoutThresholds,
}

export function setup() {
  const catalog = discoverCatalog()
  if (catalog.saleItems.length === 0) throw new Error('no running bench flash sale')
  return { users: loginAll(vus), sale: catalog.saleItems }
}

export default function (data) {
  const auth = data.users[(__VU - 1) % data.users.length]
  const item = data.sale[Math.floor(Math.random() * data.sale.length)]
  buyAndRelease(auth, [{ id: item.id, qty: 1, flashSaleItemId: item.flashSaleItemId }], { keep: true })
}

export const handleSummary = benchSummary
