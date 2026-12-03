function parts(date: Date, timeZone: string): number[] {
  const result = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date)
  return ['year', 'month', 'day', 'hour', 'minute', 'second'].map((name) => Number(result.find((item) => item.type === name)?.value))
}

export function formatZonedInput(iso: string, timeZone?: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (!timeZone) {
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  const [year, month, day, hour, minute] = parts(date, timeZone)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`
}

// Return null for nonexistent or ambiguous local minutes around clock changes.
export function parseZonedInput(value: string, timeZone?: string): string | null {
  if (!timeZone) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return null
  const [, y, m, d, h, minute] = match
  const target = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(h), Number(minute))
  const offsets = new Set<number>()
  for (let delta = -36; delta <= 36; delta += 6) {
    const sample = target + delta * 3_600_000
    const [year, month, day, hour, min, sec] = parts(new Date(sample), timeZone)
    offsets.add(Date.UTC(year, month - 1, day, hour, min, sec) - sample)
  }
  const candidates = [...offsets].map((offset) => new Date(target - offset)).filter((date) => formatZonedInput(date.toISOString(), timeZone) === value)
  return candidates.length === 1 ? candidates[0].toISOString() : null
}
