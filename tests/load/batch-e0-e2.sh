#!/usr/bin/env bash
# E0 baseline and E2 (two API instances) at the reference load chosen from the E0 probe, plus an E2 capacity probe.
# Main comparisons get 3 runs; the contention, flash-sale and retry workloads get one run per experiment.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Built\|Creat\|Start\|Recreat\|Stopp"; }
ref=${REF_RATE:-25}

for exp in E0 E2; do
  tests/load/run-bench.sh "$exp" load-01-spread 3 RATE="$ref" HOLD=2m VUS=300 2>&1 | quiet
  tests/load/run-bench.sh "$exp" load-02-hot 1 RATE="$ref" HOLD=2m VUS=300 2>&1 | quiet
  tests/load/run-bench.sh "$exp" load-03-flash 1 VUS=300 HOLD=1m 2>&1 | quiet
  tests/load/run-bench.sh "$exp" load-05-retry 1 VUS=50 HOLD=1m 2>&1 | quiet
done
for rate in 50 75; do
  RUN_TAG=-r$rate tests/load/run-bench.sh E2 load-01-spread 1 RATE=$rate WARMUP=20s HOLD=1m VUS=600 2>&1 | quiet
done
echo "batch done"
