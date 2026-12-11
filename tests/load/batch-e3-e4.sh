#!/usr/bin/env bash
# E3 (cache) and E4 (rate limit) against their E2 baselines:
#   LOAD-04 mixed reads + checkout: E2 vs E3, 3 runs each.
#   LOAD-09 normal -> 4x overload -> normal: E2 vs E4, E4 3 runs.
# E4 limits are total budgets near the measured capacity (~30 orders/s, ~5.5 cart requests per order). Per-subject
# layers are off: every k6 request comes from one IP, so an IP limit would only measure the generator.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Built\|Creat\|Start\|Recreat\|Stopp"; }
reads=${READ_RATE:-150}; orders=${ORDER_RATE:-10}; normal=${REF_RATE:-25}

for exp in E2 E3; do
  tests/load/run-bench.sh "$exp" load-04-mixed 3 READ_RATE="$reads" RATE="$orders" HOLD=2m VUS=150 2>&1 | quiet
done

# LOAD-09 logs in 3 x VUS accounts (one per VU id across its three phases): seed more than the default 1 000.
export BENCH_SEED_ENV="-e BENCH_USERS=1500"
tests/load/run-bench.sh E2 load-09-overload 1 RATE="$normal" OVERLOAD_RATE=$((normal * 4)) PHASE=1m VUS=400 2>&1 | quiet
export RATE_LIMIT_AUTH_SUBJECT=off RATE_LIMIT_CATALOG_SUBJECT=off RATE_LIMIT_CART_SUBJECT=off RATE_LIMIT_CHECKOUT_SUBJECT=off
export RATE_LIMIT_CHECKOUT_TOTAL=${CHECKOUT_TOTAL:-30/s} RATE_LIMIT_CART_TOTAL=${CART_TOTAL:-170/s}
tests/load/run-bench.sh E4 load-09-overload 3 RATE="$normal" OVERLOAD_RATE=$((normal * 4)) PHASE=1m VUS=400 2>&1 | quiet
echo "batch done"
