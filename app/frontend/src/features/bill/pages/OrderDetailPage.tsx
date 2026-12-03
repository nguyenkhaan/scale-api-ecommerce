import { useStoreFormat } from '@/context/store-timezone'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Alert, Button, FeedbackState, StatusBadge } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { isApiError } from '@/lib/api-error'
import { formatVND } from '@/lib/format'

import { useCancelOrder, useOrderQuery, type CancelNotice } from '../bill.hook'
import { canCancelOrder, canPayOrder, describeOrderLoadError, orderAvailability, totalQuantity } from '../bill.logic'
import type { Order } from '../bill.type'
import { AccountSide } from '../components/AccountSide'
import { CancelOrderDialog } from '../components/CancelOrderDialog'
import { OrderCountdown } from '../components/OrderCountdown'
import { OrderItemsList } from '../components/OrderItemsList'
import { OrderStateNotices } from '../components/OrderStateNotices'
import { OrderTimeline } from '../components/OrderTimeline'

export type OrderDetailViewProps = {
  order: Order | undefined
  loading: boolean
  loadError: string | null
  notFound: boolean
  notice: CancelNotice | null
  cancelOpen: boolean
  cancelling: boolean
  onRetry: () => void
  onOpenCancel: () => void
  onCloseCancel: () => void
  onConfirmCancel: () => void
  onDeadlineReached?: () => void
}

export function OrderDetailPage() {
  const { orderId = '' } = useParams()
  const query = useOrderQuery(orderId)
  const { cancel, cancelling, notice } = useCancelOrder(orderId)
  const [cancelOpen, setCancelOpen] = useState(false)

  const confirmCancel = async () => {
    await cancel()
    setCancelOpen(false)
  }

  return (
    <OrderDetailView
      order={query.data}
      loading={query.isPending}
      loadError={query.error ? describeOrderLoadError(query.error) : null}
      notFound={isApiError(query.error) && query.error.status === 404}
      notice={notice}
      cancelOpen={cancelOpen}
      cancelling={cancelling}
      onRetry={() => void query.refetch()}
      onOpenCancel={() => setCancelOpen(true)}
      onCloseCancel={() => setCancelOpen(false)}
      onConfirmCancel={() => void confirmCancel()}
      onDeadlineReached={() => void query.refetch()}
    />
  )
}

export function OrderDetailView(props: OrderDetailViewProps) {
  const { order, loading, loadError, notFound } = props
  return (
    <>
      <nav className="breadcrumb -mt-3" aria-label="Đường dẫn">
        <Link to="/">Trang chủ</Link><Icon name="chevron" />
        <Link to="/orders">Đơn của tôi</Link>
        {order && <><Icon name="chevron" /><span aria-current="page">Đơn {order.order_number}</span></>}
      </nav>
      <div className="ord-layout">
        <AccountSide />
        <div className="ord-main">
          {loading && <FeedbackState kind="loading" title="Đang tải đơn hàng" message="Vui lòng chờ trong giây lát." />}
          {!loading && notFound && <FeedbackState kind="notFound" title="Không tìm thấy đơn hàng" message="Đơn hàng không tồn tại hoặc không thuộc tài khoản của bạn." />}
          {!loading && !notFound && loadError && (
            <FeedbackState kind="error" title="Không thể tải đơn hàng" message={loadError} action={{ label: 'Thử lại', onClick: props.onRetry }} />
          )}
          {order && <OrderDetailBody {...props} order={order} />}
        </div>
      </div>
    </>
  )
}

function OrderDetailBody({ order, notice, cancelOpen, cancelling, onOpenCancel, onCloseCancel, onConfirmCancel, onDeadlineReached }: OrderDetailViewProps & { order: Order }) {
  const { formatClockDate } = useStoreFormat()
  const payable = canPayOrder(order)
  const overdue = orderAvailability(order) === 'overdue'
  const quantity = totalQuantity(order)
  return (
    <>
      <section className="panel ord-od-head" aria-labelledby="order-title">
        <div className="ord-od-title">
          <div><h1 id="order-title">Đơn {order.order_number}</h1><span className="muted">Đặt lúc {formatClockDate(order.created_at)}</span></div>
          <StatusBadge domain="order" value={order.status} className="ord-badge-lg" />
        </div>
        {payable && (
          <div className="ord-deadline">
            <div><Icon name="clock" /><span>Hạn thanh toán: <b className="num">{formatClockDate(order.expires_at)}</b> · <OrderCountdown expiresAt={order.expires_at} onExpire={onDeadlineReached} /></span></div>
            <span className="clock-note"><Icon name="info" />Thời gian chính thức theo hệ thống · hạn cố định 5 phút kể từ lúc đặt</span>
          </div>
        )}
        {overdue && (
          <div className="ord-deadline ord-deadline--over" role="status">
            <div><Icon name="clock" /><span>Hạn thanh toán: <b className="num">{formatClockDate(order.expires_at)}</b> · Đã quá hạn thanh toán, hệ thống đang giải phóng hàng</span></div>
          </div>
        )}
        <OrderTimeline order={order} />
        {(payable || canCancelOrder(order)) && (
          <div className="ord-od-actions">
            <Link to={`/orders/${order.id}/payment`} className="btn btn-sale btn-lg">Thanh toán</Link>
            <Button variant="secondary" className="btn-lg" onClick={onOpenCancel}>Hủy đơn</Button>
          </div>
        )}
      </section>

      {notice && <Alert tone={notice.kind === 'conflict' ? 'warning' : 'danger'}>{notice.text}</Alert>}
      <OrderStateNotices order={order} showOverdue={false} />

      <div className="ord-od-grid">
        <OrderItemsList items={order.items} />
        <aside className="ord-aside" aria-label="Thông tin nhận hàng và thanh toán">
          <section className="panel panel-pad" aria-labelledby="order-recipient-heading">
            <h2 id="order-recipient-heading" className="ord-h2">Người nhận</h2>
            <address className="ord-addr">
              <b>{order.recipient.name}</b><span className="num">{order.recipient.phone}</span><span>{order.recipient.address}</span>
            </address>
          </section>
          <section className="panel summary" aria-labelledby="order-total-heading">
            <h2 id="order-total-heading" className="sr-only">Tổng tiền</h2>
            <div className="summary-row"><span>Tạm tính ({quantity} sản phẩm)</span><span>{formatVND(order.total_amount)}</span></div>
            {order.payment_status && <div className="summary-row"><span>Thanh toán</span><StatusBadge domain="payment" value={order.payment_status} /></div>}
            <div className="summary-total">
              <span>Tổng tiền</span>
              <span className="price">{formatVND(order.total_amount)}<small>Giá đã chốt khi đặt đơn</small></span>
            </div>
          </section>
        </aside>
      </div>

      <CancelOrderDialog open={cancelOpen} busy={cancelling} onConfirm={onConfirmCancel} onClose={onCloseCancel} />
    </>
  )
}
