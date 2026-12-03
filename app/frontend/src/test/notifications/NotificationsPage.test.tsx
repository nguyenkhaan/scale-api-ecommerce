import { describe, expect, it } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

import { NotificationsListView, NotificationsPage, type NotificationListState } from '@/features/notifications/pages/NotificationsPage'
import type { Notification } from '@/features/notifications/notification.type'

const render = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
const noop = () => undefined

const notification: Notification = {
  id: 'notice-1',
  order_id: 'order-1',
  type: 'order.pending_payment',
  body: 'Đơn hàng đã được tạo và đang chờ thanh toán.',
  occurred_at: '2026-12-03T10:15:00Z',
  created_at: '2026-12-03T10:15:00Z',
  read_at: null,
}

function list(overrides: Partial<NotificationListState> = {}): NotificationListState {
  return {
    items: [],
    loading: false,
    loadingMore: false,
    error: null,
    hasMore: false,
    readIDs: new Set(),
    markingID: null,
    readError: null,
    reload: async () => undefined,
    loadMore: async () => undefined,
    markRead: noop,
    ...overrides,
  }
}

describe('NotificationsListView', () => {
  it('shows an accessible loading state', () => {
    const markup = render(<NotificationsListView list={list({ loading: true })} />)
    expect(markup).toContain('role="status"')
    expect(markup).toContain('Đang tải thông báo')
  })

  it('shows an empty inbox state', () => {
    const markup = render(<NotificationsListView list={list()} />)
    expect(markup).toContain('Bạn chưa có thông báo nào.')
    expect(markup).toContain('Đơn hàng sau khi đặt sẽ hiển thị tại đây.')
  })

  it('shows retryable load/read errors and customer order links', () => {
    const loadError = render(<NotificationsListView list={list({ error: 'Không thể tải thông báo.' })} />)
    expect(loadError).toContain('role="alert"')
    expect(loadError).toContain('Thử lại')

    const markup = render(<NotificationsListView list={list({
      items: [notification],
      readError: 'Không thể đánh dấu thông báo đã đọc. Vui lòng thử lại.',
      hasMore: true,
    })} />)
    expect(markup).toContain(notification.body)
    expect(markup).toContain('href="/orders/order-1"')
    expect(markup).toContain('Đánh dấu đã đọc')
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('Tải thêm')
    expect(markup).not.toContain('data-domain="order"')
  })

  it('marks already-read items and pending mutation accessibly', () => {
    const read = render(<NotificationsListView list={list({ items: [{ ...notification, read_at: '2026-12-03T10:20:00Z' }] })} />)
    expect(read).toContain('Đã đọc')
    expect(read).not.toContain('Đánh dấu đã đọc')

    const pending = render(<NotificationsListView list={list({ items: [notification], markingID: notification.id })} />)
    expect(pending).toContain('Đang xử lý…')
    expect(pending).toContain('disabled=""')
  })

  it('states that the order API is authoritative for current order state', () => {
    const markup = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><NotificationsPage /></MemoryRouter>
      </QueryClientProvider>,
    )
    expect(markup).toContain('Trạng thái mới nhất xem trong chi tiết đơn hàng.')
  })
})
