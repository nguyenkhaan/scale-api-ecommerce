#!/usr/bin/env bash
# Phase 2, step 3c.
#   1. Repeat the probe points next to the knee (runs 2-3), so each has three runs:
#      E0 1x10 and E2 2x5 at 30 orders/s, E2 2x10 and E2 2x5 at 35 orders/s.
#   2. Rate limit: LOAD-09 (22 -> 88 -> 22 orders/s, 1 min each), E2 vs E4 on 2 x 5 connections, 3 runs each.
#      E4 budgets are sized on the E3 capacity measured in step 3b (30 orders/s): checkout 30/s, cart 5.5 x 30 = 165/s.
#      Per-caller layers stay off because every k6 request comes from one IP. The three phases log in
#      3 x VUS accounts, so the seed holds 1 500 customers.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Building\|Built\|buildx"; }
probe=(WARMUP=20s HOLD=1m VUS=400)

RUN_TAG=-r30 RUN_START=2 tests/load/run-bench.sh E0 load-01-spread 2 RATE=30 "${probe[@]}" 2>&1 | quiet
DB_MAX_OPEN_CONNS=5 RUN_TAG=-r30-pool5 RUN_START=2 tests/load/run-bench.sh E2 load-01-spread 2 RATE=30 "${probe[@]}" 2>&1 | quiet
RUN_TAG=-r35-pool10 RUN_START=2 tests/load/run-bench.sh E2 load-01-spread 2 RATE=35 "${probe[@]}" 2>&1 | quiet
DB_MAX_OPEN_CONNS=5 RUN_TAG=-r35-pool5 RUN_START=2 tests/load/run-bench.sh E2 load-01-spread 2 RATE=35 "${probe[@]}" 2>&1 | quiet

export BENCH_SEED_ENV="-e BENCH_USERS=1500" DB_MAX_OPEN_CONNS=5
overload=(RATE=22 OVERLOAD_RATE=88 PHASE=1m VUS=400)
RUN_TAG=-pool5 tests/load/run-bench.sh E2 load-09-overload 3 "${overload[@]}" 2>&1 | quiet
export RATE_LIMIT_AUTH_SUBJECT=off RATE_LIMIT_CATALOG_SUBJECT=off RATE_LIMIT_CART_SUBJECT=off RATE_LIMIT_CHECKOUT_SUBJECT=off
export RATE_LIMIT_CHECKOUT_TOTAL=30/s RATE_LIMIT_CART_TOTAL=165/s
RUN_TAG=-pool5 tests/load/run-bench.sh E4 load-09-overload 3 "${overload[@]}" 2>&1 | quiet

node tests/load/summarize.mjs
