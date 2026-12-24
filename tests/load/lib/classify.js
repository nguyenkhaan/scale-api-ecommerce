// Pure response classifier shared between k6 workloads and Node self-checks (no k6/* imports).

export const EXPECTED_BUSINESS_REJECTION_CODES = new Set([
  'OUT_OF_STOCK',
  'INSUFFICIENT_STOCK',
  'SALE_QUOTA_EXCEEDED',
  'PURCHASE_LIMIT_EXCEEDED',
  'PRICE_CHANGED',
  'SALE_NOT_ACTIVE',
  'CART_ITEM_CHANGED',
  'PRODUCT_UNAVAILABLE',
  'LINE_VALIDATION_FAILED',
  'CHECKOUT_REJECTED',
  'IDEMPOTENCY_CONFLICT',
])

export function problemCode(res) {
  if (!res) return ''
  try {
    if (typeof res.json === 'function') {
      const code = res.json('code')
      return typeof code === 'string' ? code : ''
    }
    if (res.body && typeof res.body === 'string') {
      const parsed = JSON.parse(res.body)
      return typeof parsed?.code === 'string' ? parsed.code : ''
    }
  } catch {
    return ''
  }
  return ''
}

export function headerValue(res, name) {
  const headers = res?.headers
  if (!headers) return ''
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '')
    }
  }
  return ''
}

export function isReplayedResponse(res) {
  return headerValue(res, 'Idempotency-Replayed').toLowerCase() === 'true'
}

/**
 * Classifies a checkout/cart/preview HTTP response strictly by expected status and problem code.
 * Unrecognized statuses (401/403/404/400/422 or unknown 409 codes) return `unexpected_status`
 * so misconfigurations or auth errors are never miscounted as valid business rejections (R10).
 */
export function classify(res) {
  if (!res || res.status === 0) return 'timeout'
  if (res.status === 201) return 'success'
  if (res.status === 429) return 'rate_limited'
  if (res.status >= 500) return 'system_error'
  if (res.status === 409) {
    const code = problemCode(res)
    if (code === 'IDEMPOTENCY_IN_PROGRESS') return 'in_progress'
    if (EXPECTED_BUSINESS_REJECTION_CODES.has(code)) return 'business_rejection'
    return 'unexpected_status'
  }
  return 'unexpected_status'
}
