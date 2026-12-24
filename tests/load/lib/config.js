// Shared settings for every workload. All values come from the environment so a run can be reproduced.
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080'
export const PASSWORD = __ENV.BENCH_PASSWORD || 'bench-password'
export const LABEL = __ENV.LABEL || 'local'

export const recipient = { name: 'Bench Buyer', phone: '0900000000', address: '1 Bench Street, District 1' }

/** bench-00001@bench.local ... as created by `bench-seed`. */
export const userEmail = (n) => `bench-${String(n).padStart(5, '0')}@bench.local`

export function num(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export function durationSeconds(duration, fallbackSeconds = 30) {
  if (!duration || typeof duration !== 'string') return fallbackSeconds
  const match = /^(\d+)(s|m|h)$/.exec(duration.trim())
  if (!match) return fallbackSeconds
  const value = Number(match[1])
  if (match[2] === 'h') return value * 3600
  if (match[2] === 'm') return value * 60
  return value
}

/**
 * DEC-14 at the reference load: successful checkouts (step:order only) p95 <= 500 ms and p99 <= 1 s,
 * system errors under 1%, and zero unexpected HTTP statuses (401/403/404/422).
 */
export const checkoutThresholds = {
  'checkout_duration{step:order,outcome:success}': ['p(95)<500', 'p(99)<1000'],
  'checkout_duration{step:order,outcome:business_rejection}': ['p(95)<5000'],
  'system_error_rate{step:order}': ['rate<0.01'],
  system_error_rate: ['rate<0.01'],
  unexpected_status: ['count==0'],
  // Reporting only (always pass): makes k6 print the count of every order-step outcome.
  ...Object.fromEntries(['success', 'business_rejection', 'rate_limited', 'system_error', 'timeout', 'in_progress', 'unexpected_status']
    .map((outcome) => [`checkout_outcomes{step:order,outcome:${outcome}}`, ['count>=0']])),
}

export function steadyStateCheckoutThresholds() {
  return {
    ...checkoutThresholds,
    'checkout_duration{phase:hold,step:order,outcome:success}': ['p(95)<500', 'p(99)<1000'],
    'system_error_rate{phase:hold,step:order}': ['rate<0.01'],
    'checkout_outcomes{phase:hold,step:order,outcome:success}': ['count>=0'],
  }
}

/** k6 leaves p99 and the sample count out of its summary by default; DEC-14 needs both. */
export const summaryTrendStats = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)', 'count']
