#!/usr/bin/env bash
# Capacity probe for E3 (2 API instances, catalog cache, pool 5 per instance): one short LOAD-01 run per arrival rate,
# so the E4 total budgets are sized on the configuration they protect rather than on E0.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Built\|Creat\|Start\|Recreat\|Stopp"; }
export DB_MAX_OPEN_CONNS=5
for rate in ${RATES:-30 40 50 60}; do
  RUN_TAG=-pool5-r$rate tests/load/run-bench.sh E3 load-01-spread 1 RATE="$rate" WARMUP=20s HOLD=1m VUS=600 2>&1 | quiet
done
echo "probe done"
