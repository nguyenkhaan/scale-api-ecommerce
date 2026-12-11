#!/usr/bin/env bash
# Second batch: reruns that the first batch could not use, one measured pool change, then E3/E4.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Built\|Creat\|Start\|Recreat\|Stopp"; }

# LOAD-05 again: the deliberately dropped first reply is now its own outcome, not a system error.
for exp in E0 E2; do tests/load/run-bench.sh "$exp" load-05-retry 1 VUS=50 HOLD=1m 2>&1 | quiet; done
# E0 past saturation again, this time with the oracle afterwards.
RUN_TAG=-r50 tests/load/run-bench.sh E0 load-01-spread 1 RATE=50 WARMUP=20s HOLD=1m VUS=400 2>&1 | quiet
# One change, measured alone: E2 with 5 connections per instance, i.e. the same database total as E0 (10).
export DB_MAX_OPEN_CONNS=5
RUN_TAG=-pool5 tests/load/run-bench.sh E2 load-01-spread 3 RATE=25 HOLD=2m VUS=300 2>&1 | quiet
RUN_TAG=-pool5 tests/load/run-bench.sh E2 load-02-hot 1 RATE=25 HOLD=2m VUS=300 2>&1 | quiet
unset DB_MAX_OPEN_CONNS

tests/load/batch-e3-e4.sh
