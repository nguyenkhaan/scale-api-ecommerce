#!/usr/bin/env bash
# Runs LOAD-08 while injecting a single dependency fault (redis, api2, or bench-worker) during the
# middle `fault` phase, then restores it for the `recovery` phase and runs the invariant oracle.
#
#   scripts/run-fault-drill.sh <redis|api2|bench-worker> [phase_seconds=45]
set -euo pipefail

target=${1:?target service required: redis | api2 | bench-worker}
phase_sec=${2:-45}

case "$target" in
  redis|api2|bench-worker) ;;
  *) echo "unsupported fault target: $target (want redis, api2, or bench-worker)" >&2; exit 2 ;;
esac

export API_INSTANCES=2 CATALOG_CACHE_ENABLED=true RATE_LIMIT_ENABLED=false
profiles=(--profile bench --profile bench-scale --profile bench-tools)
compose() { docker compose "${profiles[@]}" "$@"; }

out="tests/load/results/LOAD-08"
mkdir -p "$out"
run_id="load-08-$target-$(date -u +%Y%m%dT%H%M%SZ)"

compose up -d --wait bench-postgres redis bench-rabbitmq
compose up -d api1 api2 bench-worker outbox-publisher notification-worker nginx

(
  sleep "$phase_sec"
  echo "[fault-drill] stopping $target at $(date -u +%FT%TZ)"
  compose stop "$target"
  sleep "$phase_sec"
  echo "[fault-drill] restarting $target at $(date -u +%FT%TZ)"
  compose start "$target"
) &
injector=$!

set +e
compose run --rm --no-deps -e LABEL="LOAD-08/$run_id" -e PHASE="${phase_sec}s" \
  k6 run --quiet /scripts/load-08-fault.js | tee "$out/$run_id.txt"
k6_exit=${PIPESTATUS[0]}
set -e

wait "$injector"
compose run --rm --no-deps --entrypoint verify-invariants api1 > "$out/$run_id.oracle.txt" 2>&1
oracle_exit=$?

echo "fault_drill target=$target k6_exit=$k6_exit oracle_exit=$oracle_exit" | tee -a "$out/$run_id.txt"
exit "$oracle_exit"
