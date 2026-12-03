import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { StatusBadge } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { ProductImage } from '@/components/common/ProductImage'
import { formatVND } from '@/lib/format'

import { canPayOrder, itemVariantText, totalQuantity } from '../bill.logic'
import type { Order } from '../bill.type'
import { OrderCountdown } from './OrderCountdown'

/** One order in "Đơn của tôi" (v2 card): status, payment deadline or reconciliation note, lines, total, actions. */
export function OrderListRow({ order }: { order: Order }) {
  const { formatClockDate } = useStoreFormat()
  const payable = canPayOrder(order)
  const titleId = `order-${order.id}`
  return (
    <li>
      <article className="panel ord-card" aria-labelledby={titleId}>
        <header className="ord-card-head">
          <div className="ord-card-id">
            <h2 id={titleId}><Link to={`/orders/${order.id}`}>{order.order_number}</Link></h2>
            <span className="muted">Đặt lúc {formatClockDate(order.created_at)} · {totalQuantity(order)} sản phẩm</span>
          </div>
          <div className="ord-card-status">
            <StatusBadge domain="order" value={order.status} />
            {order.reconciliation_required && <span className="badge badge-warning">Cần đối soát</span>}
          </div>
        </header>
        {payable && (
          <div className="ord-card-deadline">
            <Icon name="clock" /><OrderCountdown expiresAt={order.expires_at} />
            <span className="clock-note"><Icon name="info" />Thời gian chính thức theo hệ thống</span>
          </div>
        )}
        {order.reconciliation_required && (
          <div className="ord-card-deadline ord-card-deadline--recon">
            <Icon name="info" />
            <span>Cổng thanh toán báo kết quả sau khi đơn đã kết thúc. Đơn không được xác nhận lại; khoản tiền đang chờ cửa hàng đối soát.</span>
          </div>
        )}
        <ul className="ord-items">
          {order.items.map((item) => {
            const variant = itemVariantText(item.sku_attributes)
            return (
              <li key={item.id}>
                <span className="thumb"><ProductImage src={item.product_image_url} /></span>
                <div><b>{item.product_name}</b><small>{variant ? `Phân loại: ${variant}` : `Mã ${item.sku_code}`}</small></div>
                <span className="ord-qty num">× {item.quantity}</span>
              </li>
            )
          })}
        </ul>
        <footer className="ord-card-foot">
          <div className="ord-card-total">Tổng tiền: <span className="price">{formatVND(order.total_amount)}</span></div>
          <div className="ord-card-actions">
            {payable && <Link className="btn btn-sale btn-sm" to={`/orders/${order.id}/payment`}>Thanh toán</Link>}
            <Link className="btn btn-sm" to={`/orders/${order.id}`} aria-label={`Xem đơn ${order.order_number}`}>Xem đơn</Link>
          </div>
        </footer>
      </article>
    </li>
  )
}
