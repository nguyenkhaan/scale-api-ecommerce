#!/usr/bin/env bash
# Phase 2, step 4 (reduced): correctness and recovery, all on 2 API instances with 5 connections each.
#   1. LOAD-09 on E4 again (3 runs): the cart cleanup now retries a rate-limited delete, so carts no longer fill up
#      to the 20-line cap and return 422. E2 is not rerun: it never sees 429, so its path is unchanged.
#   2. LOAD-05 (same-key retry after a dropped reply) and LOAD-03 (scarce flash sale), 1 run each on E2.
#   3. DEC-15 (2 runs): unpaid orders at 15 orders/s for 1 min, wait past the 5-minute deadline + 35 s, then measure
#      how long each reservation took to be released after expires_at.
#   4. LOAD-10: stop RabbitMQ in the middle phase, restart it, measure notification delivery lag.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Building\|Built\|buildx"; }
export DB_MAX_OPEN_CONNS=5

(
  export BENCH_SEED_ENV="-e BENCH_USERS=1500"
  export RATE_LIMIT_AUTH_SUBJECT=off RATE_LIMIT_CATALOG_SUBJECT=off RATE_LIMIT_CART_SUBJECT=off RATE_LIMIT_CHECKOUT_SUBJECT=off
  export RATE_LIMIT_CHECKOUT_TOTAL=30/s RATE_LIMIT_CART_TOTAL=165/s
  RUN_TAG=-pool5-cleanup tests/load/run-bench.sh E4 load-09-overload 3 RATE=22 OVERLOAD_RATE=88 PHASE=1m VUS=400 2>&1 | quiet
)

RUN_TAG=-pool5 tests/load/run-bench.sh E2 load-05-retry 1 VUS=50 HOLD=1m 2>&1 | quiet
RUN_TAG=-pool5 tests/load/run-bench.sh E2 load-03-flash 1 2>&1 | quiet

for n in 1 2; do
  RUN_TAG=-pool5 RUN_START=$n tests/load/run-bench.sh E2 load-expiry-dec15 1 RATE=15 HOLD=1m 2>&1 | quiet
  echo "DEC-15 run $n: waiting 5 min 35 s for the payment deadline to pass"
  sleep 335
  scripts/verify-dec15-expiry.sh "tests/load/results/E2/load-expiry-dec15-pool5-$n.dec15.txt"
done

scripts/run-outbox-fault-drill.sh 45 30 2>&1 | quiet

node tests/load/summarize.mjs
echo "step 4 done"
