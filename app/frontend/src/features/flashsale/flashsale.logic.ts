import type { FlashSaleStatus } from './flashsale.service'

export type SaleAudience = 'customer' | 'admin'

const labels: Record<SaleAudience, Record<FlashSaleStatus, string>> = {
  customer: {
    active: 'Đang diễn ra',
    scheduled: 'Sắp diễn ra',
    ended: 'Đã kết thúc',
    stopped: 'Đã dừng',
    draft: 'Nháp',
  },
  admin: {
    active: 'Đang diễn ra',
    scheduled: 'Đã lên lịch',
    ended: 'Đã kết thúc',
    stopped: 'Đã dừng',
    draft: 'Nháp',
  },
}

const badgeClasses: Record<FlashSaleStatus, string> = {
  active: 'bg-emerald-100 text-emerald-800',
  scheduled: 'bg-amber-100 text-amber-800',
  ended: 'bg-stone-200 text-stone-700',
  stopped: 'bg-rose-100 text-rose-800',
  draft: 'bg-slate-100 text-slate-800',
}

export function saleStatusLabel(status: FlashSaleStatus, audience: SaleAudience = 'customer'): string {
  return labels[audience][status] ?? 'Không xác định'
}

export function saleStatusBadgeClass(status: FlashSaleStatus): string {
  return badgeClasses[status] ?? 'bg-slate-100 text-slate-800'
}

/** Display-only countdown target; the server remains the authority on whether a sale is open. */
export function countdownTarget(
  status: FlashSaleStatus,
  startsAt: string,
  endsAt: string,
): { label: string; at: string } | null {
  if (status === 'scheduled') return { label: 'Bắt đầu sau', at: startsAt }
  if (status === 'active') return { label: 'Kết thúc sau', at: endsAt }
  return null
}

export type CountdownParts = { days: number; hours: string; minutes: string; seconds: string }

/** Remaining time split for display; null when the target is invalid, 0 or past. */
export function countdownParts(targetISO: string, nowMs: number): CountdownParts | null {
  const diff = new Date(targetISO).getTime() - nowMs
  if (!Number.isFinite(diff) || diff <= 0) return null
  const totalSeconds = Math.floor(diff / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: pad(Math.floor((totalSeconds % 86400) / 3600)),
    minutes: pad(Math.floor((totalSeconds % 3600) / 60)),
    seconds: pad(totalSeconds % 60),
  }
}

/** `1 ngày 02:03:04` / `02:03:04`; null when the target is invalid, 0 or past. */
export function formatCountdown(targetISO: string, nowMs: number): string | null {
  const parts = countdownParts(targetISO, nowMs)
  if (!parts) return null
  const hms = `${parts.hours}:${parts.minutes}:${parts.seconds}`
  return parts.days > 0 ? `${parts.days} ngày ${hms}` : hms
}
