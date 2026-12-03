import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { adminP1 } from '@/features/admin-p1/admin-p1.service'
import { StoreTimezoneContext } from './store-timezone'

export function StoreTimezoneProvider({ children }: { children: ReactNode }) {
  const store = useQuery({ queryKey: ['store'], queryFn: adminP1.getStore, retry: false })
  let timeZone = store.data?.timezone
  if (timeZone) {
    try { new Intl.DateTimeFormat('vi-VN', { timeZone }) } catch { timeZone = undefined }
  }
  return <StoreTimezoneContext.Provider value={timeZone}>{children}</StoreTimezoneContext.Provider>
}
