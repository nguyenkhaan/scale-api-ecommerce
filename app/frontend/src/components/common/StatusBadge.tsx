import type { ReactNode } from 'react'

export type StatusDomain = 'order' | 'payment' | 'flashSale' | 'priceSource'
export type StatusAudience = 'customer' | 'admin'

export type StatusBadgeProps = {
  domain: StatusDomain
  value: string
  audience?: StatusAudience
  className?: string
  /** Dense admin tables show the label alone; the text already carries the state. */
  showIcon?: boolean
}

type StatusDefinition = {
  label: string | ((audience: StatusAudience) => string)
  tone: 'neutral' | 'warning' | 'primary' | 'success' | 'danger' | 'sale'
  icon: 'edit' | 'calendar' | 'bolt' | 'pause' | 'check' | 'clock' | 'alert' | 'tag'
}

const definitions: Record<StatusDomain, Record<string, StatusDefinition>> = {
  order: {
    pending_payment: { label: 'Chờ thanh toán', tone: 'primary', icon: 'clock' },
    confirmed: { label: 'Đã xác nhận', tone: 'success', icon: 'check' },
    payment_failed: { label: 'Thanh toán thất bại', tone: 'danger', icon: 'alert' },
    cancelled: { label: 'Đã hủy', tone: 'neutral', icon: 'pause' },
    expired: { label: 'Hết hạn', tone: 'neutral', icon: 'pause' },
  },
  payment: {
    pending: { label: 'Đang chờ', tone: 'primary', icon: 'clock' },
    unknown: { label: 'Chưa xác định', tone: 'warning', icon: 'alert' },
    succeeded: { label: 'Thành công', tone: 'success', icon: 'check' },
    failed: { label: 'Thất bại', tone: 'danger', icon: 'alert' },
  },
  flashSale: {
    draft: { label: 'Nháp', tone: 'neutral', icon: 'edit' },
    scheduled: {
      label: (audience) => (audience === 'admin' ? 'Đã lên lịch' : 'Sắp diễn ra'),
      tone: 'primary',
      icon: 'calendar',
    },
    active: { label: 'Đang diễn ra', tone: 'sale', icon: 'bolt' },
    stopped: { label: 'Đã dừng', tone: 'warning', icon: 'pause' },
    ended: { label: 'Đã kết thúc', tone: 'neutral', icon: 'check' },
  },
  priceSource: {
    regular: { label: 'Giá thường', tone: 'neutral', icon: 'tag' },
    flash_sale: { label: 'Flash sale', tone: 'sale', icon: 'bolt' },
  },
}

const toneClasses: Record<StatusDefinition['tone'], string> = {
  neutral: 'badge-neutral',
  warning: 'badge-warning',
  primary: 'badge-brand',
  success: 'badge-success',
  danger: 'badge-danger',
  sale: 'badge-sale-soft',
}

function StatusIcon({ icon }: { icon: StatusDefinition['icon'] }) {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-status-icon={icon}>
      {icon === 'check' && <path d="m3.5 8.25 2.5 2.5 6.5-6.5" />}
      {icon === 'alert' && <path d="M8 2.25 14.5 13.5h-13ZM8 6.5v3M8 11.6v.2" />}
      {icon === 'clock' && <><circle cx="8" cy="8" r="6.25" /><path d="M8 4.75V8l2.25 1.5" /></>}
      {icon === 'calendar' && <><path d="M2.5 3.5h11v10h-11Z M2.5 6.5h11 M5.5 2v3 M10.5 2v3" /></>}
      {icon === 'edit' && <path d="m10.5 2.5 3 3-8 8H2.5v-3Z" />}
      {icon === 'bolt' && <path d="M9 1.5 3.5 9H8l-1 5.5L12.5 7H8Z" />}
      {icon === 'pause' && <><circle cx="8" cy="8" r="6.25" /><path d="M6.5 5.5v5M9.5 5.5v5" /></>}
      {icon === 'tag' && <path d="M2.5 3.5v4l6 6 4-4-6-6Z M5.25 5.25h.01" />}
    </svg>
  )
}

export function StatusBadge({ domain, value, audience = 'customer', className = '', showIcon = true }: StatusBadgeProps) {
  const definition = definitions[domain][value] ?? { label: 'Không xác định', tone: 'neutral', icon: 'alert' as const }
  const label = typeof definition.label === 'function' ? definition.label(audience) : definition.label
  return (
    <span className={`badge ${toneClasses[definition.tone]} ${className}`} data-status-domain={domain} data-status-value={value}>
      {showIcon && <StatusIcon icon={definition.icon} />}
      {label}
    </span>
  )
}

export type StatusIconNode = ReactNode
