#!/usr/bin/env bash
# Phase 2, step 3a: API instances vs. database pool at the E0 reference load (22 orders/s).
# LOAD-01 (spread carts) and LOAD-02 (hot SKUs), 3 runs each:
#   E2 with 2 x 10 connections (total 20) and E2 with 2 x 5 connections (total 10, same as E0),
#   plus LOAD-02 on E0 (1 x 10) so the hot-SKU workload has its own baseline.
set -u
cd "$(dirname "$0")/../.."
common=(RATE=22 WARMUP=30s HOLD=2m VUS=300)
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Building\|Built\|buildx"; }

RUN_TAG=-ref-pool10 tests/load/run-bench.sh E2 load-01-spread 3 "${common[@]}" 2>&1 | quiet
DB_MAX_OPEN_CONNS=5 RUN_TAG=-ref-pool5 tests/load/run-bench.sh E2 load-01-spread 3 "${common[@]}" 2>&1 | quiet

RUN_TAG=-ref tests/load/run-bench.sh E0 load-02-hot 3 "${common[@]}" 2>&1 | quiet
RUN_TAG=-ref-pool10 tests/load/run-bench.sh E2 load-02-hot 3 "${common[@]}" 2>&1 | quiet
DB_MAX_OPEN_CONNS=5 RUN_TAG=-ref-pool5 tests/load/run-bench.sh E2 load-02-hot 3 "${common[@]}" 2>&1 | quiet

node tests/load/summarize.mjs
