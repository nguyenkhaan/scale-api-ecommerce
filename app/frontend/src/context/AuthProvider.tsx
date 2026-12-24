import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { authQueryKeys, useCurrentUserQuery, useLoginMutation, useLogoutMutation, useRegisterMutation } from '@/features/auth/auth.hook'
import { getCurrentUser, isAuthApiError } from '@/features/auth/auth.service'
import type { AuthContextValue, AuthState, User } from '@/features/auth/auth.type'
import { clearAllCheckoutIntents } from '@/features/checkout/checkout.logic'
import { clearPrivateQueries } from '@/lib/private-query-cache'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const currentUserQuery = useCurrentUserQuery()
  const loginMutation = useLoginMutation()
  const registerMutation = useRegisterMutation()
  const logoutMutation = useLogoutMutation()

  const state: AuthState = useMemo(() => {
    if (currentUserQuery.isPending) return { status: 'loading' }
    if (currentUserQuery.data !== null && currentUserQuery.data !== undefined) {
      return { status: 'authenticated', user: currentUserQuery.data }
    }
    return { status: 'anonymous' }
  }, [currentUserQuery.data, currentUserQuery.isPending])

  const currentUserId = state.status === 'authenticated' ? state.user.id : null
  const previousUserIdRef = useRef<string | null>(null)

  useEffect(() => {
    const previousUserId = previousUserIdRef.current
    if (previousUserId !== null && previousUserId !== currentUserId) {
      clearAllCheckoutIntents()
      void clearPrivateQueries(queryClient)
    }
    previousUserIdRef.current = currentUserId
  }, [currentUserId, queryClient])

  const value: AuthContextValue = useMemo(
    () => ({
      state,
      async refresh() {
        const previousUserId = queryClient.getQueryData<User | null>(authQueryKeys.currentUser)?.id ?? null
        await queryClient.invalidateQueries({ queryKey: authQueryKeys.currentUser })
        try {
          const nextUser = await queryClient.fetchQuery({
            queryKey: authQueryKeys.currentUser,
            queryFn: getCurrentUser,
            retry: false,
          })
          if (previousUserId !== null && previousUserId !== (nextUser?.id ?? null)) {
            clearAllCheckoutIntents()
            await clearPrivateQueries(queryClient)
          }
        } catch {
          if (previousUserId !== null) {
            clearAllCheckoutIntents()
            await clearPrivateQueries(queryClient)
          }
          // A failed session refresh is rendered as anonymous, matching the previous auth flow.
        }
      },
      async login(credentials) {
        await clearPrivateQueries(queryClient)
        await queryClient.cancelQueries({ queryKey: authQueryKeys.currentUser })
        const result = await loginMutation.mutateAsync(credentials)
        clearAllCheckoutIntents(undefined, result.user.id)
        await clearPrivateQueries(queryClient)
        queryClient.setQueryData(authQueryKeys.currentUser, result.user)
        return result.user
      },
      async register(credentials) {
        clearAllCheckoutIntents()
        await clearPrivateQueries(queryClient)
        await queryClient.cancelQueries({ queryKey: authQueryKeys.currentUser })
        const result = await registerMutation.mutateAsync(credentials)
        await clearPrivateQueries(queryClient)
        queryClient.setQueryData(authQueryKeys.currentUser, result.user)
        return result.user
      },
      async logout() {
        clearAllCheckoutIntents()
        await clearPrivateQueries(queryClient)
        try {
          await logoutMutation.mutateAsync()
          clearAllCheckoutIntents()
          await clearPrivateQueries(queryClient)
          queryClient.setQueryData(authQueryKeys.currentUser, null)
        } catch (error) {
          if (isAuthApiError(error) && error.status === 401) {
            clearAllCheckoutIntents()
            await clearPrivateQueries(queryClient)
            queryClient.setQueryData(authQueryKeys.currentUser, null)
            return
          }

          try {
            const user = await getCurrentUser()
            if (user === null) {
              clearAllCheckoutIntents()
              await clearPrivateQueries(queryClient)
              queryClient.setQueryData(authQueryKeys.currentUser, null)
              return
            }
          } catch {
            // Keep the original logout error when the session cannot be rechecked.
          }
          throw error
        }
      },
    }),
    [loginMutation, logoutMutation, queryClient, registerMutation, state],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
