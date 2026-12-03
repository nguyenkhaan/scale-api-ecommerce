import { describe, expect, it } from 'bun:test'

import { ApiError } from '@/lib/api-error'
import { createNotificationClient, buildNotificationListQuery } from '@/features/notifications/notification.service'

function clientWith(responses: Array<{ status: number; body?: unknown }>) {
  const calls: Array<{ url: string; method: string; headers: Headers }> = []
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET', headers: new Headers(init?.headers) })
    const response = responses.shift() ?? { status: 500, body: {} }
    return new Response(response.status === 204 ? null : JSON.stringify(response.body ?? {}), {
      status: response.status,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return { client: createNotificationClient({ baseURL: '/api', fetcher, readCookie: () => 'csrf-token' }), calls }
}

describe('notification service', () => {
  it('encodes cursor and limit for private cursor paging', async () => {
    const { client, calls } = clientWith([{ status: 200, body: { items: [], next_cursor: null } }])
    await client.listNotifications({ cursor: 'cursor+/=', limit: 20 })
    expect(calls[0].url).toBe('/api/notifications?cursor=cursor%2B%2F%3D&limit=20')
    expect(calls[0].method).toBe('GET')
    expect(calls[0].headers.get('X-CSRF-Token')).toBeNull()
  })

  it('marks a notification read with the CSRF token and accepts 204', async () => {
    const { client, calls } = clientWith([{ status: 204 }])
    await expect(client.markRead('notification-1')).resolves.toBeUndefined()
    expect(calls[0].url).toBe('/api/notifications/notification-1/read')
    expect(calls[0].method).toBe('POST')
    expect(calls[0].headers.get('X-CSRF-Token')).toBe('csrf-token')
  })

  it('surfaces an ownership/API failure through the shared error type', async () => {
    const { client } = clientWith([{ status: 404, body: { code: 'RESOURCE_NOT_FOUND' } }])
    const error = await client.markRead('other-user-notification').catch((value: unknown) => value)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
  })
})

describe('notification list query', () => {
  it('omits absent values and encodes supplied values', () => {
    expect(buildNotificationListQuery()).toBe('')
    expect(buildNotificationListQuery({ limit: 20 })).toBe('?limit=20')
    expect(buildNotificationListQuery({ cursor: 'a/b', limit: 20 })).toBe('?cursor=a%2Fb&limit=20')
  })
})
