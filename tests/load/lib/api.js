import http from 'k6/http'

import { BASE_URL, PASSWORD, userEmail } from './config.js'

const json = { 'Content-Type': 'application/json' }

/** Logs bench users 1..count in batches during setup; bcrypt makes this slow, so it never runs inside the measured window. */
export function loginAll(count) {
  const sessions = []
  for (let start = 1; start <= count; start += 20) {
    const batch = []
    for (let n = start; n < Math.min(start + 20, count + 1); n++) {
      batch.push(['POST', `${BASE_URL}/api/auth/login`, JSON.stringify({ email: userEmail(n), password: PASSWORD }), { headers: json, tags: { name: 'login' } }])
    }
    for (const res of http.batch(batch)) {
      if (res.status !== 200) throw new Error(`login failed: ${res.status} ${res.body}`)
      sessions.push({ session: res.cookies.salescale_session[0].value, csrf: res.json('csrf_token') })
    }
  }
  return sessions
}

export function loginAdmin() {
  const email = __ENV.ADMIN_EMAIL || 'bench-admin@bench.local'
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email, password: PASSWORD }), { headers: json, tags: { name: 'login_admin' } })
  if (res.status !== 200) throw new Error(`admin login failed (${email}): ${res.status} ${res.body}`)
  return { session: res.cookies.salescale_session[0].value, csrf: res.json('csrf_token') }
}

export function authHeaders(auth, extra = {}) {
  return { ...json, Cookie: `salescale_session=${auth.session}; salescale_csrf=${auth.csrf}`, 'X-CSRF-Token': auth.csrf, ...extra }
}

/** Regular bench SKUs (BENCH-xxxx-*) and the running sale's items, read through the public API like a shopper would. */
export function discoverCatalog() {
  const regular = []
  let cursor = ''
  do {
    const res = http.get(`${BASE_URL}/api/products?limit=100&query=Bench${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { tags: { name: 'setup' } })
    if (res.status !== 200) throw new Error(`list products: ${res.status}`)
    for (const product of res.json('items')) {
      for (const sku of product.skus) if (sku.code.startsWith('BENCH-')) regular.push({ id: sku.id, code: sku.code, productId: product.id })
    }
    cursor = res.json('next_cursor') || ''
  } while (cursor)
  regular.sort((a, b) => a.code.localeCompare(b.code))

  const sales = http.get(`${BASE_URL}/api/flash-sales`, { tags: { name: 'setup' } })
  const saleItems = []
  if (sales.status === 200) {
    for (const campaign of sales.json('items')) {
      if (campaign.status !== 'active') continue
      for (const item of campaign.items) saleItems.push({ id: item.sku_id, flashSaleItemId: item.id, campaignId: campaign.id })
    }
  }
  if (regular.length === 0) throw new Error('no bench SKUs found: run bench-seed first')
  return { regular, saleItems }
}

export function pickDistinct(list, count) {
  const chosen = new Map()
  while (chosen.size < Math.min(count, list.length)) {
    const candidate = list[Math.floor(Math.random() * list.length)]
    chosen.set(candidate.id, candidate)
  }
  return [...chosen.values()]
}
