#!/usr/bin/env bash
# LOAD-09 for E2 and E4 again, on the E3 configuration (2 API instances, pool 5 per instance), with the E4 total
# budgets sized on the E3 capacity probe (probe-e3.sh: checkout p95 <= 500 ms up to 30 orders/s): checkout 30/s and
# cart 5.5 x 30 = 165/s. Normal load is 75 % of that capacity, overload 4 x normal. Per-subject layers stay off: every
# k6 request comes from one IP. The three phases log in 3 x VUS accounts, so the seed needs more than 1 000.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Built\|Creat\|Start\|Recreat\|Stopp"; }
normal=${REF_RATE:-22}
export BENCH_SEED_ENV="-e BENCH_USERS=1500" DB_MAX_OPEN_CONNS=5
RUN_TAG=-pool5 tests/load/run-bench.sh E2 load-09-overload 1 RATE="$normal" OVERLOAD_RATE=$((normal * 4)) PHASE=1m VUS=400 2>&1 | quiet
export RATE_LIMIT_AUTH_SUBJECT=off RATE_LIMIT_CATALOG_SUBJECT=off RATE_LIMIT_CART_SUBJECT=off RATE_LIMIT_CHECKOUT_SUBJECT=off
export RATE_LIMIT_CHECKOUT_TOTAL=${CHECKOUT_TOTAL:-30/s} RATE_LIMIT_CART_TOTAL=${CART_TOTAL:-165/s}
RUN_TAG=-pool5 tests/load/run-bench.sh E4 load-09-overload 3 RATE="$normal" OVERLOAD_RATE=$((normal * 4)) PHASE=1m VUS=400 2>&1 | quiet
echo "batch done"
