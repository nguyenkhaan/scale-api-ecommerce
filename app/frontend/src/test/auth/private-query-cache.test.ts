import { describe, expect, it } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'

import { authQueryKeys } from '@/features/auth/auth.hook'
import type { User } from '@/features/auth/auth.type'
import { orderQueryKeys } from '@/features/bill/bill.hook'
import { cartQueryKeys } from '@/features/cart/cart.hook'
import { catalogQueryKeys } from '@/features/catalog/catalog.hook'
import { simulatorQueryKeys } from '@/features/payment/payment.hook'
import { clearPrivateQueries, isCurrentUser, isPrivateQueryKey } from '@/lib/private-query-cache'

const alice: User = { id: 'user-alice', email: 'alice@example.com', role: 'customer' }
const bob: User = { id: 'user-bob', email: 'bob@example.com', role: 'customer' }

describe('private query cache boundary (R01)', () => {
  it('classifies private/admin queries separately from public queries', () => {
    const privateKeys: readonly (readonly unknown[])[] = [
      cartQueryKeys.all,
      cartQueryKeys.current(alice.id),
      orderQueryKeys.all,
      orderQueryKeys.detail('order-1', alice.id),
      simulatorQueryKeys.sessions,
      ['admin-reconciliations', 'open', '', 0],
      ['admin-orders', { status: 'pending_payment' }, 0],
      ['admin-order', 'order-1'],
      ['admin-categories', 0],
      catalogQueryKeys.adminProduct('prod-1'),
      catalogQueryKeys.adminProducts(20, 'active'),
      ['catalog', 'admin-inventories'],
      ['catalog', 'inventory-pages'],
      ['inventory-adjustments', 'sku-1'],
    ]

    for (const key of privateKeys) {
      expect(isPrivateQueryKey(key)).toBe(true)
    }

    const publicKeys: readonly (readonly unknown[])[] = [
      authQueryKeys.currentUser,
      ['store'],
      catalogQueryKeys.categories,
      catalogQueryKeys.products(20, ''),
      catalogQueryKeys.product('prod-1'),
      ['flash-sales', 'public', 'running'],
      ['flash-sales', 'public', 'detail', 'campaign-1'],
    ]

    for (const key of publicKeys) {
      expect(isPrivateQueryKey(key)).toBe(false)
    }
  })

  it('scopes cart and order detail query keys per authenticated user', () => {
    expect(cartQueryKeys.current(alice.id)).not.toEqual(cartQueryKeys.current(bob.id))
    expect(orderQueryKeys.detail('order-42', alice.id)).not.toEqual(orderQueryKeys.detail('order-42', bob.id))
  })

  it('cancels in-flight private fetches and clears private caches while keeping public catalog cache', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(authQueryKeys.currentUser, alice)
    queryClient.setQueryData(cartQueryKeys.current(alice.id), { items: [{ id: 'alice-item' }] })
    queryClient.setQueryData(orderQueryKeys.detail('order-1', alice.id), { id: 'order-1', recipient_name: 'Alice' })
    queryClient.setQueryData(['admin-order', 'order-1'], { id: 'order-1' })
    queryClient.setQueryData(['catalog', 'admin-inventories'], { items: [{ sku_id: 'sku-1' }] })
    queryClient.setQueryData(['catalog', 'inventory-pages'], { pages: [] })
    queryClient.setQueryData(['inventory-adjustments', 'sku-1'], { pages: [] })
    queryClient.setQueryData(catalogQueryKeys.products(20, ''), { pages: [{ items: [{ id: 'pub-1' }], next_cursor: null }] })
    queryClient.setQueryData(['store'], { name: 'SaleScale' })

    // Simulate a slow in-flight cart fetch for Alice that resolves AFTER clearPrivateQueries runs.
    let resolveSlowFetch!: (value: { items: Array<{ id: string }> }) => void
    let receivedSignal: AbortSignal | undefined
    const slowFetchPromise = queryClient
      .fetchQuery({
        queryKey: cartQueryKeys.current(alice.id),
        queryFn: ({ signal }) => {
          receivedSignal = signal
          return new Promise<{ items: Array<{ id: string }> }>((resolve) => {
            resolveSlowFetch = resolve
          })
        },
      })
      .catch(() => undefined)

    await clearPrivateQueries(queryClient)
    expect(receivedSignal?.aborted).toBe(true)

    // Even if the underlying transport ignores AbortSignal and resolves late, cache must stay empty.
    resolveSlowFetch({ items: [{ id: 'alice-late-item' }] })
    await slowFetchPromise

    expect(queryClient.getQueryData(cartQueryKeys.current(alice.id))).toBeUndefined()
    expect(queryClient.getQueryData(orderQueryKeys.detail('order-1', alice.id))).toBeUndefined()
    expect(queryClient.getQueryData(['admin-order', 'order-1'])).toBeUndefined()
    expect(queryClient.getQueryData(['catalog', 'admin-inventories'])).toBeUndefined()
    expect(queryClient.getQueryData(['catalog', 'inventory-pages'])).toBeUndefined()
    expect(queryClient.getQueryData(['inventory-adjustments', 'sku-1'])).toBeUndefined()

    // Public data remains intact.
    expect(queryClient.getQueryData(catalogQueryKeys.products(20, ''))).toBeDefined()
    expect(queryClient.getQueryData(['store'])).toEqual({ name: 'SaleScale' })
  })

  it('prevents late mutation writes from repopulating cache after logout or account switch', () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(authQueryKeys.currentUser, alice)
    expect(isCurrentUser(queryClient, alice.id)).toBe(true)

    // Logout (200 or 401): currentUser becomes null
    queryClient.setQueryData(authQueryKeys.currentUser, null)
    expect(isCurrentUser(queryClient, alice.id)).toBe(false)

    // Bob logs in: Alice's late mutation must be rejected
    queryClient.setQueryData(authQueryKeys.currentUser, bob)
    expect(isCurrentUser(queryClient, alice.id)).toBe(false)
    expect(isCurrentUser(queryClient, bob.id)).toBe(true)
  })
})
