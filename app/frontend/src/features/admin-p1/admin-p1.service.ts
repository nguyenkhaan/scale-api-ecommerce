import { API_BASE_URL } from '@/api/base-url'
import { createJsonHttp, type JsonHttpOptions } from '@/lib/json-http'
import type { Order } from '@/features/bill/bill.type'

export type Store = { name: string; description: string; logo_url: string; contact: string; timezone: string }
export type Category = { id: string; name: string; slug: string; description: string; is_visible: boolean }
export type Page<T> = { items: T[]; has_more: boolean }
export type AdminOrder = Pick<Order, 'id' | 'order_number' | 'status' | 'total_amount' | 'currency' | 'created_at' | 'expires_at'>
export type OrderDetail = { order: Order; terminal_at: string | null; payment_events: { event_id: string; event_type: string; result: string; received_at: string }[] }
export type Reconciliation = { id: string; order_id: string; payment_event_id: string; payment_session_id: string | null; reason: string; status: 'open' | 'reviewed'; review_note: string | null; reviewed_at: string | null; created_at: string; event_id: string; event_type: string; result: string; amount: number; currency: string; source_verified: boolean; received_at: string }
export type SaleStatistics = { campaign_id: string; reserved: number; sold: number; rejected_checkouts: number }

export function createAdminP1Client(options: JsonHttpOptions) {
  const http = createJsonHttp(options)
  return {
  getStore: () => http.json<Store>('/store', { method: 'GET' }),
  saveStore: (body: Store) => http.json<Store>('/admin/store', { method: 'PUT', body }),
  categories: (offset: number) => http.json<Page<Category>>(`/admin/categories?limit=20&offset=${offset}`, { method: 'GET' }),
  saveCategory: (body: Omit<Category, 'id'>, id?: string) => http.json<Category>(id ? `/admin/categories/${encodeURIComponent(id)}` : '/admin/categories', { method: id ? 'PUT' : 'POST', body }),
  orders: (query: URLSearchParams) => http.json<Page<AdminOrder>>(`/admin/orders?${query}`, { method: 'GET' }),
  order: (id: string) => http.json<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}`, { method: 'GET' }),
  reconciliations: (query: URLSearchParams) => http.json<Page<Reconciliation>>(`/admin/payment-reconciliations?${query}`, { method: 'GET' }),
  review: (id: string, note: string) => http.noContent(`/admin/payment-reconciliations/${encodeURIComponent(id)}/review`, { method: 'POST', body: { note } }),
  statistics: (id: string) => http.json<SaleStatistics>(`/admin/flash-sales/${encodeURIComponent(id)}/statistics`, { method: 'GET' }),
  }
}

export const adminP1 = createAdminP1Client({ baseURL: API_BASE_URL })
