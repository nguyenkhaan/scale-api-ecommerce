import { useState } from 'react'
import { Link } from 'react-router-dom'

import { FeedbackState, LoadMoreButton } from '@/components/common'
import { Icon } from '@/components/common/Icon'

import { AccountSide } from '../components/AccountSide'

import { useOrders } from '../bill.hook'
import type { OrderTabKey } from '../bill.logic'
import type { Order } from '../bill.type'
import { OrderListRow } from '../components/OrderListRow'
import { OrderStatusTabs } from '../components/OrderStatusTabs'

export type OrderListState = {
  items: Order[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
  reload: () => Promise<unknown>
  loadMore: () => Promise<unknown>
}

export function OrdersPage() {
  const [tab, setTab] = useState<OrderTabKey>('all')
  return (
    <>
      <nav className="breadcrumb -mt-3" aria-label="Đường dẫn">
        <Link to="/">Trang chủ</Link><Icon name="chevron" /><span aria-current="page">Đơn của tôi</span>
      </nav>
      <div className="ord-layout">
        <AccountSide />
        <div className="ord-main">
          <h1 className="ord-h1">Đơn của tôi</h1>
          <div className="panel"><OrderStatusTabs active={tab} onChange={setTab} /></div>
          <OrdersList key={tab} tab={tab} />
        </div>
      </div>
    </>
  )
}

/** Remounted per tab so each status filter starts from its own first page. */
function OrdersList({ tab }: { tab: OrderTabKey }) {
  return <OrdersListView list={useOrders(tab)} filtered={tab !== 'all'} />
}

export function OrdersListView({ list, filtered }: { list: OrderListState; filtered: boolean }) {
  return (
    <div>
      {list.loading && <FeedbackState kind="loading" title="Đang tải đơn hàng" message="Vui lòng chờ trong giây lát." />}

      {list.error && (
        <FeedbackState kind="error" title="Không thể tải đơn hàng" message={list.error} action={{ label: 'Thử lại', onClick: () => void list.reload() }} />
      )}

      {!list.loading && !list.error && list.items.length === 0 && (
        <FeedbackState
          kind="empty"
          title={filtered ? 'Không có đơn hàng nào ở trạng thái này.' : 'Bạn chưa có đơn hàng nào.'}
          message={filtered ? 'Thử chọn trạng thái khác.' : 'Đơn hàng sau khi đặt sẽ hiển thị tại đây.'}
        />
      )}

      {list.items.length > 0 && (
        <ul className="ord-list m-0 list-none p-0">
          {list.items.map((order) => (
            <OrderListRow key={order.id} order={order} />
          ))}
        </ul>
      )}

      {list.hasMore && !list.loading && (
        <div className="ord-more mt-3">
          <LoadMoreButton loading={list.loadingMore} onClick={() => void list.loadMore()} />
        </div>
      )}
    </div>
  )
}
