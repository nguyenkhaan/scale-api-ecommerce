import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'

import { Alert, Button, FeedbackState, LoadMoreButton } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { useStoreFormat } from '@/context/store-timezone'

import { AccountSide } from '@/features/bill/components/AccountSide'

import { useNotifications } from '../notification.hook'
import type { Notification } from '../notification.type'

export type NotificationListState = {
  items: Notification[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
  readIDs: Set<string>
  markingID: string | null
  readError: string | null
  reload: () => Promise<unknown>
  loadMore: () => Promise<unknown>
  markRead: (id: string) => void
}

export function NotificationsPage() {
  const list = useNotifications()
  return (
    <>
      <nav className="breadcrumb -mt-3" aria-label="Đường dẫn">
        <Link to="/">Trang chủ</Link><Icon name="chevron" /><span aria-current="page">Thông báo</span>
      </nav>
      <div className="ord-layout">
        <AccountSide />
        <section className="ord-main ntf-main" aria-labelledby="notifications-heading">
          <header>
            <h1 id="notifications-heading" className="ord-h1">Thông báo</h1>
            <p className="ntf-intro">Các cập nhật về đơn hàng của bạn. Trạng thái mới nhất xem trong chi tiết đơn hàng.</p>
          </header>
          <NotificationsListView list={list} />
        </section>
      </div>
    </>
  )
}

export function NotificationsListView({ list }: { list: NotificationListState }) {
  const { formatClockDate } = useStoreFormat()
  // The mark-read button disappears once read; move focus to the same card's order link so keyboard users
  // keep their place instead of falling back to the page body.
  const orderLinks = useRef(new Map<string, HTMLAnchorElement>())
  const focusAfterRead = useRef<string | null>(null)
  useEffect(() => {
    const id = focusAfterRead.current
    if (id === null) return
    const read = list.readIDs.has(id) || list.items.some((item) => item.id === id && item.read_at !== null)
    if (read) {
      orderLinks.current.get(id)?.focus()
      focusAfterRead.current = null
    } else if (list.markingID === null && list.readError) {
      focusAfterRead.current = null
    }
  })
  return (
    <div className="ntf-content">
      {list.loading && <FeedbackState kind="loading" title="Đang tải thông báo" message="Vui lòng chờ trong giây lát." />}
      {list.error && <FeedbackState kind="error" title="Không thể tải thông báo" message={list.error} action={{ label: 'Thử lại', onClick: () => void list.reload() }} />}
      {!list.loading && !list.error && list.items.length === 0 && (
        <FeedbackState kind="empty" title="Bạn chưa có thông báo nào." message="Đơn hàng sau khi đặt sẽ hiển thị tại đây." />
      )}
      {list.readError && <Alert tone="danger">{list.readError}</Alert>}
      {list.items.length > 0 && (
        <ul className="ntf-list" aria-label="Danh sách thông báo">
          {list.items.map((notification) => {
            const read = notification.read_at !== null || list.readIDs.has(notification.id)
            return (
              <li key={notification.id}>
                <article className={`panel ntf-card${read ? '' : ' ntf-card--unread'}`}>
                  <div className="ntf-card-copy">
                    <span className="ntf-mark" aria-hidden="true"><Icon name="bell" /></span>
                    <div className="ntf-message">
                      <p id={`ntf-body-${notification.id}`}>{notification.body}</p>
                      <time dateTime={notification.occurred_at}>{formatClockDate(notification.occurred_at)}</time>
                    </div>
                  </div>
                  <div className="ntf-actions">
                    <Link
                      ref={(element) => {
                        if (element) orderLinks.current.set(notification.id, element)
                        else orderLinks.current.delete(notification.id)
                      }}
                      className="btn btn-sm btn-outline-brand"
                      aria-describedby={`ntf-body-${notification.id}`}
                      to={`/orders/${encodeURIComponent(notification.order_id)}`}
                    >
                      Xem đơn
                    </Link>
                    {read ? (
                      <span className="ntf-read">Đã đọc</span>
                    ) : (
                      <Button
                        variant="secondary"
                        className="btn-sm"
                        disabled={list.markingID !== null}
                        loading={list.markingID === notification.id}
                        aria-describedby={`ntf-body-${notification.id}`}
                        onClick={() => {
                          focusAfterRead.current = notification.id
                          list.markRead(notification.id)
                        }}
                      >
                        Đánh dấu đã đọc
                      </Button>
                    )}
                  </div>
                </article>
              </li>
            )
          })}
        </ul>
      )}
      {list.hasMore && !list.loading && (
        <div className="ntf-more">
          <LoadMoreButton loading={list.loadingMore} onClick={() => void list.loadMore()} />
        </div>
      )}
    </div>
  )
}
