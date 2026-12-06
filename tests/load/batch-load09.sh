#!/usr/bin/env bash
# LOAD-09 for E2 and E4. The three phases log in 3 x VUS accounts, so the seed needs more than the default 1 000.
set -u
cd "$(dirname "$0")/../.."
quiet() { grep -v "Container\|Pull\|Download\|Extract\|Waiting\|Healthy\|OK   0\|goose:\|Built\|Creat\|Start\|Recreat\|Stopp"; }
export BENCH_SEED_ENV="-e BENCH_USERS=1500"
tests/load/run-bench.sh E2 load-09-overload 1 RATE=25 OVERLOAD_RATE=100 PHASE=1m VUS=400 2>&1 | quiet
export RATE_LIMIT_AUTH_SUBJECT=off RATE_LIMIT_CATALOG_SUBJECT=off RATE_LIMIT_CART_SUBJECT=off RATE_LIMIT_CHECKOUT_SUBJECT=off
export RATE_LIMIT_CHECKOUT_TOTAL=30/s RATE_LIMIT_CART_TOTAL=170/s
tests/load/run-bench.sh E4 load-09-overload 3 RATE=25 OVERLOAD_RATE=100 PHASE=1m VUS=400 2>&1 | quiet
echo "batch done"
