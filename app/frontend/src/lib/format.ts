export function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount)
}

/** `20:00` in the viewer's locale clock, for sale windows. */
export function formatClock(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

/** `20:00, 10/10/2026`: the clock first, as sale windows are read. */
export function formatClockDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return `${formatClock(isoString)}, ${formatDate(isoString)}`
}

/** `10/10/2026`: day, month and year with slashes. */
export function formatDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return `${formatDayMonth(isoString)}/${date.getFullYear()}`
}

/** "hôm nay", "ngày mai", "hôm qua" or "dd/MM" for a moment, relative to the viewer's calendar day. */
export function relativeDay(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const midnight = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const days = Math.round((midnight(date) - midnight(now)) / 86_400_000)
  if (days === 0) return 'hôm nay'
  if (days === 1) return 'ngày mai'
  if (days === -1) return 'hôm qua'
  return formatDayMonth(isoString)
}

/** `10/10`: day and month with a slash (the vi-VN locale would print `10-10`). */
export function formatDayMonth(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toLocaleString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}
