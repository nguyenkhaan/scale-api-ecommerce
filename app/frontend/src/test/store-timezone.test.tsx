import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { StoreTimezoneContext, useStoreFormat } from '@/context/store-timezone'
import { formatClock, formatDate, relativeDay } from '@/lib/format'
import { formatZonedInput, parseZonedInput } from '@/lib/zoned-input'

describe('store timezone', () => {
  it('uses the store calendar across midnight and daylight-saving changes', () => {
    const instant = '2026-12-31T18:30:00Z'
    expect(formatClock(instant, 'Asia/Ho_Chi_Minh')).toBe('01:30')
    expect(formatDate(instant, 'Asia/Ho_Chi_Minh')).toBe('01/01/2027')
    expect(formatDate(instant, 'America/New_York')).toBe('31/12/2026')
    expect(relativeDay(instant, new Date('2026-12-31T16:00:00Z'), 'Asia/Ho_Chi_Minh')).toBe('ngày mai')
    expect(relativeDay('2026-03-09T04:30:00Z', new Date('2026-03-08T05:30:00Z'), 'America/New_York')).toBe('ngày mai')
  })

  it('provides the configured timezone to displayed times', () => {
    function Clock() { const { formatClock: clock } = useStoreFormat(); return <span>{clock('2026-12-31T18:30:00Z')}</span> }
    const html = renderToStaticMarkup(<StoreTimezoneContext.Provider value="Asia/Ho_Chi_Minh"><Clock /></StoreTimezoneContext.Provider>)
    expect(html).toContain('01:30')
  })

  it('converts form times in the store timezone and rejects daylight-saving gaps and duplicates', () => {
    expect(formatZonedInput('2026-12-31T18:30:00Z', 'Asia/Ho_Chi_Minh')).toBe('2027-01-01T01:30')
    expect(parseZonedInput('2027-01-01T01:30', 'Asia/Ho_Chi_Minh')).toBe('2026-12-31T18:30:00.000Z')
    expect(parseZonedInput('2026-01-01T12:00', 'Asia/Kathmandu')).toBe('2026-01-01T06:15:00.000Z')
    expect(parseZonedInput('2026-03-08T02:30', 'America/New_York')).toBeNull()
    expect(parseZonedInput('2026-11-01T01:30', 'America/New_York')).toBeNull()
  })
})
