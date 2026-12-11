#!/usr/bin/env bash
# Capacity probe for E0: one short LOAD-01 run per arrival rate, to find where checkout latency bends.
set -u
cd "$(dirname "$0")/../.."
for rate in ${RATES:-25 50 100 150}; do
  RUN_TAG=-r$rate tests/load/run-bench.sh E0 load-01-spread 1 RATE=$rate WARMUP=20s HOLD=1m VUS=400 2>&1 | grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:"
done
