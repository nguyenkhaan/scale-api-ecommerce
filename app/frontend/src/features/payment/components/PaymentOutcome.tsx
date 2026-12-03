import { useStoreFormat } from '@/context/store-timezone'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Icon, type IconName } from '@/components/common/Icon'

import type { Order } from '@/features/bill/bill.type'

import type { PaymentViewKind } from '../payment.logic'

const primaryLink = 'btn btn-primary btn-lg'
const secondaryLink = 'btn btn-lg'

type Props = { kind: PaymentViewKind; order: Order }

/** Outcome panel for the official order state. Pending states never use failure wording. */
export function PaymentOutcome({ kind, order }: Props) {
  const { formatDateTime } = useStoreFormat()
  const viewOrder = (
    <Link to={`/orders/${order.id}`} className={kind === 'confirmed' ? primaryLink : secondaryLink}>
      Xem đơn
    </Link>
  )
  switch (kind) {
    case 'confirmed':
      return (
        <Outcome tone="success" title="Thanh toán thành công" text={`Đơn ${order.order_number} đã được xác nhận.`}>
          {viewOrder}
          <Link to="/products" className={secondaryLink}>Tiếp tục mua sắm</Link>
        </Outcome>
      )
    case 'failed':
      return (
        <Outcome tone="danger" title="Thanh toán thất bại" text="Đơn hàng chưa được xác nhận và hàng đã được trả lại kho. Bạn có thể đặt lại từ giỏ hàng.">
          <Link to="/cart" className={primaryLink}>Đặt lại</Link>
          {viewOrder}
        </Outcome>
      )
    case 'cancelled':
      return (
        <Outcome tone="info" title="Đơn hàng đã được hủy" text="Đơn này không còn cần thanh toán.">
          <Link to="/products" className={primaryLink}>Tiếp tục mua sắm</Link>
          {viewOrder}
        </Outcome>
      )
    case 'expired':
      return (
        <Outcome tone="warning" title="Đơn hàng đã hết hạn thanh toán" text="Hàng đã được trả lại kho nên đơn này không thể thanh toán nữa.">
          <Link to="/products" className={primaryLink}>Tiếp tục mua sắm</Link>
          {viewOrder}
        </Outcome>
      )
    case 'overdue':
      return (
        <Outcome tone="warning" title="Đã quá hạn thanh toán, hệ thống đang giải phóng hàng" text="Đơn này không thể thanh toán nữa. Trạng thái đơn sẽ được cập nhật sau ít phút.">
          {viewOrder}
        </Outcome>
      )
    case 'checking':
      return (
        <Outcome
          tone="info"
          title="Đang chờ kết quả thanh toán…"
          text="Chưa nhận được kết quả chính thức từ cổng thanh toán. Đừng thanh toán lại để tránh bị trừ tiền hai lần. Trang sẽ tự cập nhật khi có kết quả."
        >
          {viewOrder}
        </Outcome>
      )
    case 'waiting':
      return (
        <Outcome tone="info" title="Đang chờ kết quả thanh toán…" text={`Hoàn tất thanh toán trước ${formatDateTime(order.expires_at)}. Trang sẽ tự cập nhật khi có kết quả.`}>
          {viewOrder}
        </Outcome>
      )
    case 'loading':
      return null
  }
}

type OutcomeProps = { tone: 'info' | 'success' | 'warning' | 'danger'; title: string; text: string; children: ReactNode }

const callouts: Record<OutcomeProps['tone'], { className: string; icon: IconName }> = {
  info: { className: 'ord-callout--brand', icon: 'clock' },
  success: { className: 'ord-callout--success', icon: 'shield' },
  warning: { className: 'ord-callout--warning', icon: 'info' },
  danger: { className: 'ord-callout--danger', icon: 'info' },
}

/** v2 callout: a coloured edge, the official outcome and what the customer can do next. */
function Outcome({ tone, title, text, children }: OutcomeProps) {
  const callout = callouts[tone]
  return (
    <section aria-label="Kết quả thanh toán" className={`ord-callout ${callout.className}`}>
      <Icon name={callout.icon} />
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="ord-callout-actions">{children}</div>
      </div>
    </section>
  )
}
