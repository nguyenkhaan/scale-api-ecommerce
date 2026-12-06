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

/**
 * DEC-14 at the reference load: successful checkouts p95 <= 500 ms and p99 <= 1 s, system errors under 1 %.
 * k6 only reports tagged sub-metrics that appear in thresholds, so the per-outcome ones are listed here too.
 */
export const checkoutThresholds = {
  'checkout_duration{outcome:success}': ['p(95)<500', 'p(99)<1000'],
  'checkout_duration{outcome:business_rejection}': ['p(95)<5000'],
  system_error_rate: ['rate<0.01'],
  // Reporting only (always pass): makes k6 print the count of every outcome.
  ...Object.fromEntries(['success', 'business_rejection', 'rate_limited', 'system_error', 'timeout', 'in_progress']
    .map((outcome) => [`checkout_outcomes{outcome:${outcome}}`, ['count>=0']])),
}

/** k6 leaves p99 and the sample count out of its summary by default; DEC-14 needs both. */
export const summaryTrendStats = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)', 'count']
