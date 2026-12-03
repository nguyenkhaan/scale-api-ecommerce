import { API_BASE_URL } from '@/api/base-url'
import { createJsonHttp, type JsonHttpOptions } from '@/lib/json-http'

import type { NotificationPage } from './notification.type'

export type NotificationListParams = {
  cursor?: string
  limit?: number
}

export function buildNotificationListQuery(params: NotificationListParams = {}): string {
  const query = new URLSearchParams()
  if (params.cursor) query.set('cursor', params.cursor)
  if (params.limit) query.set('limit', String(params.limit))
  const text = query.toString()
  return text === '' ? '' : `?${text}`
}

export function createNotificationClient(options: JsonHttpOptions) {
  const http = createJsonHttp(options)
  return {
    listNotifications: (params?: NotificationListParams) =>
      http.json<NotificationPage>(`/notifications${buildNotificationListQuery(params)}`, { method: 'GET' }),
    markRead: (notificationID: string) =>
      http.noContent(`/notifications/${encodeURIComponent(notificationID)}/read`, { method: 'POST' }),
  }
}

export const notificationClient = createNotificationClient({ baseURL: API_BASE_URL })
export const NOTIFICATION_PAGE_SIZE = 20

export function createNotificationPageFetcher(client: Pick<typeof notificationClient, 'listNotifications'>) {
  return (cursor?: string) => client.listNotifications({ cursor, limit: NOTIFICATION_PAGE_SIZE })
}
