import { createContext, useContext } from 'react'
import * as format from '@/lib/format'

export const StoreTimezoneContext = createContext<string | undefined>(undefined)

export function useStoreFormat() {
  const timeZone = useContext(StoreTimezoneContext)
  return {
    timeZone,
    formatClock: (value: string) => format.formatClock(value, timeZone),
    formatClockDate: (value: string) => format.formatClockDate(value, timeZone),
    formatDate: (value: string) => format.formatDate(value, timeZone),
    formatDayMonth: (value: string) => format.formatDayMonth(value, timeZone),
    formatDateTime: (value: string) => format.formatDateTime(value, timeZone),
    relativeDay: (value: string, now?: Date) => format.relativeDay(value, now, timeZone),
  }
}
