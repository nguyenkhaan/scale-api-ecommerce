#!/usr/bin/env bash
# Runs one workload for one experiment, N times, each on a freshly reset and seeded bench database, then checks the
# business invariants (INV-01..12) after every run. Results: tests/load/results/<exp>/<scenario>-<n>.{json,oracle.txt}.
#
#   tests/load/run-bench.sh <E0|E2|E3|E4> <scenario file without .js> [runs] [k6 env as KEY=VALUE ...]
#   tests/load/run-bench.sh E0 load-01-spread 3 RATE=20 HOLD=2m
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash on Windows would rewrite /scripts/... into a Windows path.

exp=${1:?experiment}; scenario=${2:?scenario}; runs=${3:-3}; shift $(( $# < 3 ? $# : 3 ))
root=$(cd "$(dirname "$0")/../.." && pwd); cd "$root"

case "$exp" in
  E0) export API_INSTANCES=1 CATALOG_CACHE_ENABLED=false RATE_LIMIT_ENABLED=false ;;
  E2) export API_INSTANCES=2 CATALOG_CACHE_ENABLED=false RATE_LIMIT_ENABLED=false ;;
  E3) export API_INSTANCES=2 CATALOG_CACHE_ENABLED=true RATE_LIMIT_ENABLED=false ;;
  E4) export API_INSTANCES=2 CATALOG_CACHE_ENABLED=true RATE_LIMIT_ENABLED=true ;;
  *) echo "unknown experiment $exp" >&2; exit 2 ;;
esac
profiles=(--profile bench --profile bench-tools)
[ "$API_INSTANCES" = 2 ] && profiles+=(--profile bench-scale)
compose() { docker compose "${profiles[@]}" "$@"; }
apis=(api1); [ "$API_INSTANCES" = 2 ] && apis+=(api2)

out="tests/load/results/$exp"; mkdir -p "$out"
tag=${RUN_TAG:-} # e.g. RUN_TAG=-r50 keeps runs at different rates apart
k6env=(); for kv in "$@"; do k6env+=(-e "$kv"); done

compose build api1 >/dev/null
compose up -d --wait bench-postgres redis
start=${RUN_START:-1} # RUN_START=3 resumes an interrupted series without overwriting runs 1-2
for n in $(seq "$start" $((start + runs - 1))); do
  label="$exp/$scenario$tag-$n"
  echo "== $label"
  compose stop nginx bench-worker "${apis[@]}" >/dev/null 2>&1 || true
  # Bench database only: drop and recreate the schema (faster than down migrations, works on a brand-new volume).
  compose exec -T bench-postgres psql -q -U scalingsale -d scalingsale_bench -c "SET client_min_messages = warning; DROP SCHEMA public CASCADE; CREATE SCHEMA public;" >/dev/null
  compose run --rm --no-deps --entrypoint migrate api1 up >/dev/null
  # Cached pages and rate-limit counters of the previous run must not leak into this one.
  compose exec -T redis redis-cli FLUSHDB >/dev/null
  compose run --rm --no-deps -e ALLOW_BENCH_SEED=true ${BENCH_SEED_ENV:-} --entrypoint bench-seed api1
  compose up -d --force-recreate "${apis[@]}" bench-worker nginx >/dev/null
  # Wait for every instance directly (not the first answer through the gateway); stop if one never comes up.
  for api in "${apis[@]}"; do
    ready=no
    for _ in $(seq 1 60); do
      compose exec -T nginx wget -q -O /dev/null "http://$api:4000/api/health/ready" 2>/dev/null && { ready=yes; break; }
      sleep 1
    done
    [ "$ready" = yes ] || { echo "$api did not become ready" >&2; exit 1; }
  done
  # CPU/RAM of every container every 5 s while k6 runs (PRD: publish resources with each result).
  ( while true; do docker stats --no-stream --format '{{.Name}} cpu={{.CPUPerc}} mem={{.MemUsage}}' | grep scale-api-ecommerce; echo ---; sleep 5; done ) \
    > "$out/$scenario$tag-$n.stats.txt" 2>/dev/null & sampler=$!
  # k6 exits non-zero when a threshold (DEC-14) fails; that is a result to record, not a reason to skip the oracle.
  set +e
  compose run --rm --no-deps -e LABEL="$label" "${k6env[@]}" k6 run --quiet "/scripts/$scenario.js" | tee "$out/$scenario$tag-$n.txt"
  k6status=${PIPESTATUS[0]}
  set -e
  kill "$sampler" 2>/dev/null || true
  echo "thresholds $([ "$k6status" = 0 ] && echo passed || echo "failed (k6 exit $k6status)")" | tee -a "$out/$scenario$tag-$n.txt"
  compose run --rm --no-deps --entrypoint verify-invariants api1 > "$out/$scenario$tag-$n.oracle.txt" 2>&1 \
    && echo "oracle: all invariants hold" || { echo "oracle: VIOLATIONS, see $out/$scenario$tag-$n.oracle.txt"; }
done
{
  echo "commit $(git rev-parse --short HEAD)$(git diff --quiet || echo '+dirty')"
  echo "date $(date -u +%FT%TZ)"
  docker info --format 'docker {{.ServerVersion}} cpus={{.NCPU}} mem={{.MemTotal}} os={{.OperatingSystem}}'
  echo "api_instances $API_INSTANCES cache $CATALOG_CACHE_ENABLED rate_limit $RATE_LIMIT_ENABLED"
  echo "db_pool open=${DB_MAX_OPEN_CONNS:-10} idle=${DB_MAX_IDLE_CONNS:-2} per instance"
  env | grep -E '^(RATE_LIMIT_|CATALOG_CACHE_|FLASH_SALE_CACHE_)' | sort || true
  echo "k6 args $*"
} > "$out/$scenario$tag.env.txt"
