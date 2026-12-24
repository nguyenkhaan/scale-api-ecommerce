import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { useOptionalUserId } from '@/features/auth/auth.hook'
import { orderQueryKeys } from '@/features/bill/bill.hook'
import { cartQueryKeys } from '@/features/cart/cart.hook'
import type { CheckoutPreview } from '@/features/cart/cart.type'
import { isApiError, type LineError } from '@/lib/api-error'

import { checkoutClient } from './checkout.service'
import {
  buildPlaceOrderRequest,
  classifyPlaceOrderFailure,
  clearIntent,
  getCheckoutIntentStorage,
  interpretAttempt,
  markIntentStatus,
  readStoredIntent,
  resolveIntent,
  validateRecipient,
} from './checkout.logic'
import type { CheckoutIntent, CheckoutOutcome, PlaceOrderRequest, RecipientErrors, RecipientInput } from './checkout.type'
import type { PlaceOrderState } from './components/PlaceOrderSection'

type Args = {
  preview: CheckoutPreview | null
  acknowledged: boolean
  onPriceChanged: () => void
  onCartChanged: () => void
  onRejected?: (errors: LineError[]) => void
}

type ActiveAttempt = { intent: CheckoutIntent; request: PlaceOrderRequest }

export function usePlaceOrder({ preview, acknowledged, onPriceChanged, onCartChanged, onRejected }: Args): PlaceOrderState {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userId = useOptionalUserId()
  const [recipient, setRecipient] = useState<RecipientInput>({ name: '', phone: '', address: '' })
  const [errors, setErrors] = useState<RecipientErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [outcome, setOutcome] = useState<CheckoutOutcome | null>(() =>
    readStoredIntent(getCheckoutIntentStorage(), userId) ? { kind: 'unknown' } : null,
  )
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null)
  const activeAttempt = useRef<ActiveAttempt | null>(null)
  const activeAttemptKey = useRef<string | null>(null)
  const recoveredForUser = useRef<string | null | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const storage = useCallback(() => getCheckoutIntentStorage(), [])

  const finish = useCallback(
    async (next: CheckoutOutcome) => {
      setOutcome(next)
      setRetryCountdown(next.kind === 'overload' ? next.retryAfterSeconds : null)
      if (next.kind === 'created') {
        clearIntent(storage(), userId)
        activeAttempt.current = null
        activeAttemptKey.current = null
        await queryClient.invalidateQueries({ queryKey: cartQueryKeys.all })
        await queryClient.invalidateQueries({ queryKey: orderQueryKeys.all })
        navigate(`/orders/${next.order.id}`)
      } else if (next.kind === 'rejected') {
        clearIntent(storage(), userId)
        activeAttempt.current = null
        activeAttemptKey.current = null
        onRejected?.(next.lineErrors)
      } else if (next.kind === 'price_changed') {
        clearIntent(storage(), userId)
        activeAttempt.current = null
        activeAttemptKey.current = null
        onPriceChanged()
      } else if (next.kind === 'cart_changed') {
        clearIntent(storage(), userId)
        activeAttempt.current = null
        activeAttemptKey.current = null
        onCartChanged()
      } else if (next.kind === 'intent_conflict') {
        clearIntent(storage(), userId)
        activeAttempt.current = null
        activeAttemptKey.current = null
      } else if ((next.kind === 'unknown' || next.kind === 'processing') && activeAttempt.current) {
        activeAttempt.current = {
          ...activeAttempt.current,
          intent: markIntentStatus(storage(), activeAttempt.current.intent, 'unknown', userId),
        }
      }
    },
    [navigate, onCartChanged, onPriceChanged, onRejected, queryClient, storage, userId],
  )

  const checkResult = useCallback(async () => {
    const key = activeAttempt.current?.intent.key ?? activeAttemptKey.current
    if (!key) return
    setSubmitting(true)
    try {
      const result = await checkoutClient.getAttempt(key)
      await finish(interpretAttempt(result))
    } catch (error) {
      if (isApiError(error) && error.status === 404) {
        clearIntent(storage(), userId)
        activeAttempt.current = null
        activeAttemptKey.current = null
        setOutcome(null)
        return
      }
      const next = classifyPlaceOrderFailure(error)
      setOutcome(next.kind === 'unknown' ? { kind: 'unknown', requestID: next.requestID } : next)
    } finally {
      setSubmitting(false)
    }
  }, [finish, storage, userId])

  useEffect(() => {
    if (recoveredForUser.current === userId) return
    recoveredForUser.current = userId
    const stored = readStoredIntent(storage(), userId)
    if (!stored) return
    activeAttemptKey.current = stored.key
    void checkResult()
  }, [checkResult, storage, userId])

  const send = useCallback(
    async (attempt: ActiveAttempt) => {
      activeAttempt.current = attempt
      activeAttemptKey.current = attempt.intent.key
      setSubmitting(true)
      setOutcome(null)
      try {
        const result = await checkoutClient.placeOrder(attempt.intent.key, attempt.request)
        await finish({ kind: 'created', order: result.order })
      } catch (error) {
        await finish(classifyPlaceOrderFailure(error))
      } finally {
        setSubmitting(false)
      }
    },
    [finish],
  )

  const submit = useCallback(async () => {
    if (preview === null || !acknowledged || submitting) return
    const nextErrors = validateRecipient(recipient)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const request = buildPlaceOrderRequest(preview, recipient)
    const intent = resolveIntent(storage(), request, undefined, userId)
    await send({ intent, request })
  }, [acknowledged, preview, recipient, send, storage, submitting, userId])

  const retry = useCallback(async () => {
    if (outcome?.kind === 'price_changed') {
      setOutcome(null)
      onPriceChanged()
      return
    }
    if (outcome?.kind === 'cart_changed') {
      setOutcome(null)
      onCartChanged()
      return
    }
    if (outcome?.kind === 'overload' && (retryCountdown ?? 0) > 0) return
    if (activeAttempt.current) {
      await send(activeAttempt.current)
    } else if (activeAttemptKey.current) {
      await checkResult()
    }
  }, [checkResult, onCartChanged, onPriceChanged, outcome, retryCountdown, send])

  useEffect(() => {
    if (outcome?.kind === 'overload' && retryCountdown !== null && retryCountdown > 0) {
      const id = setTimeout(() => setRetryCountdown((current) => (current === null ? null : Math.max(0, current - 1))), 1000)
      return () => clearTimeout(id)
    }
    return undefined
  }, [outcome?.kind, retryCountdown])

  useEffect(() => {
    if (outcome?.kind !== 'unknown' || (activeAttempt.current === null && activeAttemptKey.current === null)) return undefined
    timer.current = setTimeout(() => void checkResult(), 5000)
    return () => {
      if (timer.current !== null) clearTimeout(timer.current)
    }
  }, [checkResult, outcome?.kind])

  return { recipient, setRecipient, errors, submitting, outcome, retryCountdown, submit, retry, checkResult }
}
