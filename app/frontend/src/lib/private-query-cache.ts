import type { QueryClient } from '@tanstack/react-query'

import { authQueryKeys } from '@/features/auth/auth.hook'
import type { User } from '@/features/auth/auth.type'

const PRIVATE_ROOT_KEYS = new Set([
  'cart',
  'orders',
  'payment-simulator',
  'admin-reconciliations',
  'admin-orders',
  'admin-order',
  'admin-categories',
  'inventory-adjustments',
])

const PRIVATE_CATALOG_SUBKEYS = new Set([
  'admin-product',
  'admin-products',
  'admin-inventories',
  'inventory-pages',
])

export function isPrivateQueryKey(queryKey: readonly unknown[]): boolean {
  const root = queryKey[0]
  if (typeof root !== 'string') return false
  if (PRIVATE_ROOT_KEYS.has(root)) return true
  if (root === 'catalog' && typeof queryKey[1] === 'string' && PRIVATE_CATALOG_SUBKEYS.has(queryKey[1])) {
    return true
  }
  return false
}

/**
 * Cancels every in-flight private/admin query before removing cached entries so a late response from the
 * previous account cannot write stale data back into the shared QueryClient.
 */
export async function clearPrivateQueries(queryClient: QueryClient): Promise<void> {
  const predicate = (query: { queryKey: readonly unknown[] }) => isPrivateQueryKey(query.queryKey)
  await queryClient.cancelQueries({ predicate })
  queryClient.removeQueries({ predicate })
}

/**
 * Guards manual `setQueryData` writes after an async mutation so a slow request started by a previous
 * account cannot repopulate the cache after logout or account switch.
 */
export function isCurrentUser(queryClient: QueryClient, expectedUserId: string | null): boolean {
  if (expectedUserId === null) return true
  const current = queryClient.getQueryData<User | null>(authQueryKeys.currentUser)
  return current?.id === expectedUserId
}
