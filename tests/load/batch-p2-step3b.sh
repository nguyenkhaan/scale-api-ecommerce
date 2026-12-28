#!/usr/bin/env bash
# Phase 2, step 3b. All 2-instance runs use 5 connections per instance unless the tag says pool10,
# so the database sees the same 10-connection total as E0.
#   1. Rerun LOAD-01 E2 2x5 runs 2-3 at the reference load (run 2 failed to start in step 3a).
#   2. Capacity probes near saturation: E2 2x10, E2 2x5 and E3 2x5 at 30/35/40 orders/s.
#   3. Cache: LOAD-04 (150 reads/s + 10 orders/s), E2 vs E3, 3 runs each.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Building\|Built\|buildx"; }
ref=(RATE=22 WARMUP=30s HOLD=2m VUS=300)

DB_MAX_OPEN_CONNS=5 RUN_TAG=-ref-pool5 RUN_START=2 tests/load/run-bench.sh E2 load-01-spread 2 "${ref[@]}" 2>&1 | quiet

for rate in 30 35 40; do
  RUN_TAG=-r$rate-pool10 tests/load/run-bench.sh E2 load-01-spread 1 RATE=$rate WARMUP=20s HOLD=1m VUS=400 2>&1 | quiet
  DB_MAX_OPEN_CONNS=5 RUN_TAG=-r$rate-pool5 tests/load/run-bench.sh E2 load-01-spread 1 RATE=$rate WARMUP=20s HOLD=1m VUS=400 2>&1 | quiet
  DB_MAX_OPEN_CONNS=5 RUN_TAG=-r$rate-pool5 tests/load/run-bench.sh E3 load-01-spread 1 RATE=$rate WARMUP=20s HOLD=1m VUS=400 2>&1 | quiet
done

DB_MAX_OPEN_CONNS=5 RUN_TAG=-pool5 tests/load/run-bench.sh E2 load-04-mixed 3 READ_RATE=150 RATE=10 2>&1 | quiet
DB_MAX_OPEN_CONNS=5 RUN_TAG=-pool5 tests/load/run-bench.sh E3 load-04-mixed 3 READ_RATE=150 RATE=10 2>&1 | quiet

node tests/load/summarize.mjs
