import { formatClockDate } from '@/lib/format'
import { useStoreFormat } from '@/context/store-timezone'

import { orderAvailability } from '../bill.logic'
import type { Order } from '../bill.type'

type Step = { state?: 'done' | 'now' | 'bad'; title: string; note: string }

/** Middle step of the timeline, from the official order state. */
function paymentStep(order: Order, timeZone?: string): Step {
  switch (order.status) {
    case 'confirmed': return { state: 'done', title: 'Đã thanh toán', note: 'Hệ thống đã nhận kết quả thanh toán' }
    case 'payment_failed': return { state: 'bad', title: 'Thanh toán thất bại', note: 'Hàng và suất đã được trả lại' }
    case 'cancelled': return { state: 'bad', title: 'Đã hủy đơn', note: 'Hàng và suất đã được trả lại' }
    case 'expired': return { state: 'bad', title: 'Hết hạn thanh toán', note: 'Hàng và suất đã được trả lại' }
    default:
      return orderAvailability(order) === 'overdue'
        ? { state: 'bad', title: 'Quá hạn thanh toán', note: 'Hệ thống đang giải phóng hàng' }
        : { state: 'now', title: 'Chờ thanh toán', note: `Hạn ${formatClockDate(order.expires_at, timeZone)}` }
  }
}

/**
 * Three-step progress of an order (v2 OrderDetail): placed, payment, confirmed. An order that ended without
 * confirmation never shows success wording, even when a late payment is under reconciliation.
 */
export function OrderTimeline({ order }: { order: Order }) {
  const { timeZone, formatClockDate: storeClockDate } = useStoreFormat()
  const open = order.status === 'pending_payment' || order.status === 'confirmed'
  const steps: Step[] = [
    { state: 'done', title: open ? 'Đặt đơn thành công' : 'Đã đặt đơn', note: `${storeClockDate(order.created_at)} · hàng và suất sale được giữ` },
    paymentStep(order, timeZone),
    order.status === 'confirmed'
      ? { state: 'done', title: 'Đã xác nhận', note: 'Đơn đã được xác nhận' }
      : open
        ? { title: 'Đã xác nhận', note: 'Sau khi hệ thống nhận thanh toán' }
        : { title: 'Đơn đã đóng', note: 'Đơn không còn chờ thanh toán' },
  ]
  return (
    <ol className="ord-timeline" aria-label="Tiến trình đơn">
      {steps.map((step) => (
        <li key={step.title} className={step.state} aria-current={step.state === 'now' ? 'step' : undefined}>
          <b>{step.title}</b><small>{step.note}</small>
        </li>
      ))}
    </ol>
  )
}
