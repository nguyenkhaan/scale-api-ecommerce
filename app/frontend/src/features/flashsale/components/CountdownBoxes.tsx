import { countdownParts, type CountdownParts } from '../flashsale.logic'
import { useNow } from '../use-now'

/** Hours including whole days, so a long window reads `30:05:00` instead of hiding the day. */
function totalHours(parts: CountdownParts): string {
  return parts.days > 0 ? String(parts.days * 24 + Number(parts.hours)) : parts.hours
}

/** `01 : 24 : 30` boxes; shows a neutral note once the target passes instead of a negative time. */
export function CountdownBoxes({ target }: { target: string }) {
  const parts = countdownParts(target, useNow())
  if (!parts) return <span className="clock-note">Đang chờ hệ thống cập nhật</span>
  const hours = totalHours(parts)
  return (
    <span className="countdown num" role="timer" aria-live="off" aria-label={`Còn ${hours} giờ ${parts.minutes} phút ${parts.seconds} giây`}>
      <span>{hours}</span>:<span>{parts.minutes}</span>:<span>{parts.seconds}</span>
    </span>
  )
}

/** `01:24:30` as plain text, for the promo banner. */
export function CountdownText({ target }: { target: string }) {
  const parts = countdownParts(target, useNow())
  if (!parts) return <>--:--:--</>
  return <>{totalHours(parts)}:{parts.minutes}:{parts.seconds}</>
}
