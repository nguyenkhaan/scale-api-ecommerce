import { isApiError } from '@/lib/api-error'
import { sha256Hex } from '@/lib/sha256'
import type { CheckoutPreview } from '@/features/cart/cart.type'

import type {
  CheckoutIntent,
  CheckoutIntentStatus,
  CheckoutOutcome,
  IdempotencyResult,
  Order,
  PlaceOrderRequest,
  RecipientErrors,
  RecipientInput,
} from './checkout.type'

export const CHECKOUT_INTENT_STORAGE_KEY = 'salescale.checkout-intent'

export function checkoutIntentStorageKey(userId?: string | null): string {
  return userId ? `${CHECKOUT_INTENT_STORAGE_KEY}:${userId}` : CHECKOUT_INTENT_STORAGE_KEY
}

const fallbackIntentStorage = new Map<string, string>()

export function getCheckoutIntentStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage
  } catch {
    // Private browsing can expose sessionStorage but reject access; use the in-memory fallback.
  }
  return {
    getItem: (key) => fallbackIntentStorage.get(key) ?? null,
    setItem: (key, value) => void fallbackIntentStorage.set(key, value),
    removeItem: (key) => void fallbackIntentStorage.delete(key),
  }
}

export function clearAllCheckoutIntents(
  storage?: Pick<Storage, 'length' | 'key' | 'removeItem'>,
  keepUserId?: string,
): void {
  const keepKey = keepUserId ? checkoutIntentStorageKey(keepUserId) : null
  for (const key of [...fallbackIntentStorage.keys()]) {
    if (key !== keepKey) fallbackIntentStorage.delete(key)
  }
  const target = storage ?? safeSessionStorage()
  if (!target) return
  const keysToRemove: string[] = []
  for (let index = 0; index < target.length; index++) {
    const key = target.key(index)
    if (key === null || key === keepKey) continue
    if (key === CHECKOUT_INTENT_STORAGE_KEY || key.startsWith(`${CHECKOUT_INTENT_STORAGE_KEY}:`)) {
      keysToRemove.push(key)
    }
  }
  for (const key of keysToRemove) {
    target.removeItem(key)
  }
}

function safeSessionStorage(): Pick<Storage, 'length' | 'key' | 'removeItem'> | null {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage
  } catch {
    return null
  }
  return null
}

export function buildPlaceOrderRequest(preview: CheckoutPreview, recipient: RecipientInput): PlaceOrderRequest {
  return {
    lines: preview.lines,
    currency: 'VND',
    expected_total: preview.total_amount,
    recipient: {
      name: recipient.name.trim(),
      phone: recipient.phone.trim(),
      address: recipient.address.trim(),
    },
  }
}

export function intentFingerprint(request: PlaceOrderRequest): string {
  const canonical = JSON.stringify({
    ...request,
    lines: [...request.lines].sort((left, right) => left.cart_item_id.localeCompare(right.cart_item_id)),
  })
  return sha256Hex(canonical)
}

export function readStoredIntent(
  storage: Pick<Storage, 'getItem'>,
  userId?: string | null,
): CheckoutIntent | undefined {
  return readIntent(storage.getItem(checkoutIntentStorageKey(userId)))
}

export function resolveIntent(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  request: PlaceOrderRequest,
  newKey: () => string = () => globalThis.crypto.randomUUID(),
  userId?: string | null,
): CheckoutIntent {
  const storageKey = checkoutIntentStorageKey(userId)
  const fingerprint = intentFingerprint(request)
  const stored = readIntent(storage.getItem(storageKey))
  if (stored?.fingerprint === fingerprint) return stored

  const intent: CheckoutIntent = { key: newKey(), fingerprint, status: 'pending' }
  storage.setItem(storageKey, JSON.stringify(intent))
  return intent
}

export function markIntentStatus(
  storage: Pick<Storage, 'setItem'>,
  intent: CheckoutIntent,
  status: CheckoutIntentStatus,
  userId?: string | null,
): CheckoutIntent {
  const updated: CheckoutIntent = { key: intent.key, fingerprint: intent.fingerprint, status }
  storage.setItem(checkoutIntentStorageKey(userId), JSON.stringify(updated))
  return updated
}

export function clearIntent(storage: Pick<Storage, 'removeItem'>, userId?: string | null): void {
  storage.removeItem(checkoutIntentStorageKey(userId))
}

export function validateRecipient(input: RecipientInput): RecipientErrors {
  const errors: RecipientErrors = {}
  const name = input.name.trim()
  const phone = input.phone.trim()
  const address = input.address.trim()

  if (name.length === 0) errors.name = 'Vui lòng nhập họ tên.'
  else if (name.length > 120) errors.name = 'Họ tên tối đa 120 ký tự.'
  if (phone.length === 0) errors.phone = 'Vui lòng nhập số điện thoại.'
  else if (phone.length < 8 || phone.length > 20) errors.phone = 'Số điện thoại cần 8–20 ký tự.'
  if (address.length === 0) errors.address = 'Vui lòng nhập địa chỉ nhận hàng.'
  else if (address.length > 500) errors.address = 'Địa chỉ tối đa 500 ký tự.'

  return errors
}

export function classifyPlaceOrderFailure(error: unknown): CheckoutOutcome {
  if (!isApiError(error)) return { kind: 'unknown' }
  if (error.status === 0 || error.code === 'INVALID_RESPONSE' || [500, 502, 503, 504].includes(error.status)) {
    return { kind: 'unknown', requestID: error.requestID }
  }
  if (error.status === 401) return { kind: 'unauthenticated' }
  if (error.status === 422) return { kind: 'invalid', violations: error.violations }
  if (error.status === 429) return { kind: 'overload', retryAfterSeconds: error.retryAfterSeconds ?? 1 }
  if (error.status !== 409) return { kind: 'unknown', requestID: error.requestID }

  if (error.code === 'IDEMPOTENCY_IN_PROGRESS') {
    return { kind: 'processing', retryAfterSeconds: error.retryAfterSeconds ?? 1 }
  }
  if (error.code === 'PRICE_CHANGED') return { kind: 'price_changed', lineErrors: error.lineErrors }
  if (error.code === 'CART_ITEM_CHANGED') return { kind: 'cart_changed' }
  if (error.code === 'IDEMPOTENCY_CONFLICT') return { kind: 'intent_conflict' }

  return { kind: 'rejected', code: error.code, lineErrors: error.lineErrors }
}

export function interpretAttempt(result: IdempotencyResult): CheckoutOutcome {
  if (result.response_status === 201) return { kind: 'created', order: result.response_body as Order }
  if (result.response_status === 409) {
    const body = result.response_body
    const code = typeof body.code === 'string' ? body.code : 'UNKNOWN_ERROR'
    return {
      kind: 'rejected',
      code,
      lineErrors: Array.isArray(body.line_errors) ? body.line_errors.filter(isLineError) : [],
    }
  }
  return { kind: 'unknown' }
}

function readIntent(value: string | null): CheckoutIntent | undefined {
  if (value === null) return undefined
  try {
    const parsed = JSON.parse(value) as unknown
    if (!isRecord(parsed) || typeof parsed.key !== 'string' || typeof parsed.fingerprint !== 'string') return undefined
    const status = parsed.status === 'pending' || parsed.status === 'unknown' ? parsed.status : undefined
    return status ? { key: parsed.key, fingerprint: parsed.fingerprint, status } : { key: parsed.key, fingerprint: parsed.fingerprint }
  } catch {
    return undefined
  }
}

function isLineError(value: unknown): value is { sku_id: string; requested_quantity: number; code: string } {
  return isRecord(value) && typeof value.sku_id === 'string' && typeof value.requested_quantity === 'number' && typeof value.code === 'string'
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null
}
