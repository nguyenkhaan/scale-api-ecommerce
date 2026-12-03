import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'

import { usePagedList } from '@/lib/use-paged-list'

import { createNotificationPageFetcher, notificationClient } from './notification.service'

const notificationPageFetcher = createNotificationPageFetcher(notificationClient)

export function useNotifications() {
  const list = usePagedList(notificationPageFetcher, 'thông báo')
  const [readIDs, setReadIDs] = useState<Set<string>>(() => new Set())
  const [readError, setReadError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: (notificationID: string) => notificationClient.markRead(notificationID),
    onSuccess: (_result, notificationID) => {
      setReadIDs((previous) => new Set(previous).add(notificationID))
    },
    onError: () => setReadError('Không thể đánh dấu thông báo đã đọc. Vui lòng thử lại.'),
  })

  return {
    ...list,
    readIDs,
    markingID: mutation.isPending ? mutation.variables : null,
    readError,
    markRead: (notificationID: string) => {
      setReadError(null)
      mutation.mutate(notificationID)
    },
  }
}
