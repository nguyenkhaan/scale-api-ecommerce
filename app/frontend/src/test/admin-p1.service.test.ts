import { describe, expect, it } from 'bun:test'
import { createAdminP1Client } from '@/features/admin-p1/admin-p1.service'

describe('admin P1 API client', () => {
  it('sends the category update with session credentials and CSRF', async () => {
    let request: { url: string; init?: RequestInit } | undefined
    const client = createAdminP1Client({ baseURL: '/api', readCookie: () => 'csrf-value', fetcher: async (url, init) => {
      request = { url: String(url), init }
      return new Response(JSON.stringify({ id: 'category-1' }), { status: 200 })
    } })
    await client.saveCategory({ name: 'Điện tử', slug: 'dien-tu', description: '', is_visible: false }, 'category-1')
    expect(request?.url).toBe('/api/admin/categories/category-1')
    expect(request?.init?.method).toBe('PUT')
    expect(request?.init?.credentials).toBe('include')
    expect(((request?.init?.headers ?? {}) as Record<string, string>)['X-CSRF-Token']).toBe('csrf-value')
    expect(JSON.parse(String(request?.init?.body)).is_visible).toBe(false)
  })

  it('sends review notes and accepts an empty 204 response', async () => {
    let request: { url: string; init?: RequestInit } | undefined
    const client = createAdminP1Client({ baseURL: '/api', readCookie: () => 'token', fetcher: async (url, init) => {
      request = { url: String(url), init }
      return new Response(null, { status: 204 })
    } })
    await client.review('case-1', 'Đã rà soát')
    expect(request?.url).toBe('/api/admin/payment-reconciliations/case-1/review')
    expect(JSON.parse(String(request?.init?.body))).toEqual({ note: 'Đã rà soát' })
  })
})
