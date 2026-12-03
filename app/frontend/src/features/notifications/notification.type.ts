export type NotificationType =
  | 'order.pending_payment'
  | 'order.confirmed'
  | 'order.payment_failed'
  | 'order.cancelled'
  | 'order.expired'

export type Notification = {
  id: string
  order_id: string
  type: NotificationType
  body: string
  occurred_at: string
  created_at: string
  read_at: string | null
}

export type NotificationPage = {
  items: Notification[]
  next_cursor: string | null
}
