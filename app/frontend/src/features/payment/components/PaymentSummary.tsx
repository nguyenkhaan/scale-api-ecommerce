import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { StatusBadge } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { OrderCountdown } from '@/features/bill/components/OrderCountdown'
import { canPayOrder, ORDER_POLL_INTERVAL_MS } from '@/features/bill/bill.logic'
import type { Order } from '@/features/bill/bill.type'
import { formatVND } from '@/lib/format'

import type { PaymentSession } from '../payment.type'

type Props = {
  order: Order
  session: PaymentSession | null
  onDeadlineReached: () => void
}

/** The payment session (v2 Payment): amount, order, reference, deadline and the official states from the server. */
export function PaymentSummary({ order, session, onDeadlineReached }: Props) {
  const { formatClockDate } = useStoreFormat()
  const payable = canPayOrder(order)
  return (
    <section className="panel ord-session" aria-labelledby="payment-session-heading">
      <h2 id="payment-session-heading" className="ord-h2">Phiên thanh toán</h2>
      <div className="ord-amount">
        <span>Số tiền</span>
        <span className="price">{formatVND(session?.amount ?? order.total_amount)}</span>
        <small>Thanh toán bằng VND</small>
      </div>
      <dl className="ord-kv">
        <div><dt>Mã đơn</dt><dd><Link to={`/orders/${order.id}`} className="num">{order.order_number}</Link></dd></div>
        <div><dt>Mã tham chiếu phiên</dt><dd className="ord-mono">{session?.simulator_reference ?? (payable ? 'Đang tạo phiên…' : '—')}</dd></div>
        <div>
          <dt>Hạn thanh toán</dt>
          <dd>
            <b className="num">{formatClockDate(order.expires_at)}</b>
            {payable && <><br /><OrderCountdown expiresAt={order.expires_at} onExpire={onDeadlineReached} /></>}
          </dd>
        </div>
      </dl>
      <div className="ord-official">
        <span className="ord-official-label">Trạng thái chính thức từ hệ thống</span>
        {order.payment_status && <span className="ord-pill">Phiên: <StatusBadge domain="payment" value={order.payment_status} /></span>}
        <span className="ord-pill">Đơn: <StatusBadge domain="order" value={order.status} /></span>
        <span className="ord-official-time"><Icon name="clock" />Tự làm mới mỗi {ORDER_POLL_INTERVAL_MS / 1000} giây · Thời gian chính thức theo hệ thống</span>
      </div>
    </section>
  )
}
