#!/usr/bin/env bash
# Runs one workload for one experiment, N times, each on a freshly reset and seeded bench database, then checks the
# business invariants (INV-01..12) after every run.
# Artifacts per run: tests/load/results/<exp>/<scenario><tag>-<n>.{manifest.json,json,txt,stats.txt,oracle.txt}.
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
workers=(bench-worker outbox-publisher notification-worker)

out="tests/load/results/$exp"; mkdir -p "$out"
tag=${RUN_TAG:-} # e.g. RUN_TAG=-r50 keeps runs at different rates apart
k6env=(); for kv in "$@"; do k6env+=(-e "$kv"); done
k6_args="$*"

commit_sha=$(git rev-parse HEAD)
commit_short=$(git rev-parse --short HEAD)
is_dirty=$(git diff --quiet && echo false || echo true)
docker_info=$(docker info --format 'docker={{.ServerVersion}} cpus={{.NCPU}} mem={{.MemTotal}} os={{.OperatingSystem}}' 2>/dev/null || echo 'unknown')

# Build every application service: api2 and the workers have their own images, and compose would otherwise reuse a
# stale image from an older commit while the manifest records the new one.
# One at a time: they share the Dockerfile, so later builds reuse the cache, and parallel `go mod download` can fail.
for svc in "${apis[@]}" "${workers[@]}"; do compose build "$svc" >/dev/null; done
compose up -d --wait bench-postgres redis bench-rabbitmq

# Pin what actually runs: application image IDs, base image digests and the host, recorded in every manifest.
images_json=$(
  for svc in "${apis[@]}" "${workers[@]}" bench-postgres redis bench-rabbitmq nginx k6; do
    img=$(compose config --format json 2>/dev/null | python3 -c 'import json,sys; c=json.load(sys.stdin); s=c["services"][sys.argv[1]]; print(s.get("image") or c["name"] + "-" + sys.argv[1])' "$svc")
    id=$(docker image inspect -f '{{.Id}}' "$img" 2>/dev/null || echo unknown)
    digest=$(docker image inspect -f '{{if .RepoDigests}}{{index .RepoDigests 0}}{{end}}' "$img" 2>/dev/null || true)
    printf '%s\t%s\t%s\t%s\n' "$svc" "$img" "$id" "$digest"
  done | python3 -c 'import json,sys; print(json.dumps({s: {"image": i, "id": d, "repo_digest": r or None} for s, i, d, r in (l.rstrip("\n").split("\t") for l in sys.stdin)}))'
)
host_json=$(python3 -c 'import json,os,platform,sys
cpu = next((l.split(":",1)[1].strip() for l in open("/proc/cpuinfo") if l.startswith("model name")), platform.processor())
mem = next((int(l.split()[1]) // 1024 for l in open("/proc/meminfo") if l.startswith("MemTotal")), None)
print(json.dumps({"kernel": platform.release(), "cpu_model": cpu, "logical_cpus": os.cpu_count(), "mem_mib": mem}))')
export images_json host_json

start=${RUN_START:-1} # RUN_START=3 resumes an interrupted series without overwriting runs 1-2
failed_runs=0

write_manifest() {
  local manifest_path=$1 run_id=$2 started_utc=$3 finished_utc=$4 status=$5 k6_exit=$6 oracle_exit=$7 db_orders=$8 valid=$9
  python3 - "$manifest_path" "$run_id" "$exp" "$scenario" "$commit_sha" "$commit_short" "$is_dirty" \
    "$started_utc" "$finished_utc" "$status" "$k6_exit" "$oracle_exit" "$db_orders" "$valid" \
    "$API_INSTANCES" "${DB_MAX_OPEN_CONNS:-10}" "${DB_MAX_IDLE_CONNS:-2}" \
    "$CATALOG_CACHE_ENABLED" "$RATE_LIMIT_ENABLED" "$docker_info" "$k6_args" <<'PY'
import json, os, sys
(path, run_id, exp, scenario, commit, commit_short, dirty, started, finished, status,
 k6_exit, oracle_exit, db_orders, valid, api_instances, pool_open, pool_idle,
 cache_enabled, rl_enabled, docker_info, k6_args) = sys.argv[1:22]

def maybe_int(v):
    try: return int(v)
    except Exception: return None

tuning = {k: v for k, v in sorted(os.environ.items())
          if k.startswith(("RATE_LIMIT_", "CATALOG_CACHE_", "FLASH_SALE_CACHE_", "CHECKOUT_", "DB_STATEMENT_"))}

doc = {
    "run_id": run_id,
    "experiment": exp,
    "scenario": scenario,
    "commit": commit,
    "commit_short": commit_short,
    "dirty": dirty == "true",
    "started_at_utc": started,
    "finished_at_utc": finished or None,
    "status": status,
    "valid": valid == "true",
    "k6_exit_code": maybe_int(k6_exit),
    "oracle_exit_code": maybe_int(oracle_exit),
    "db_orders_count": maybe_int(db_orders),
    "config": {
        "api_instances": int(api_instances),
        "db_pool_open_per_instance": int(pool_open),
        "db_pool_idle_per_instance": int(pool_idle),
        "catalog_cache_enabled": cache_enabled == "true",
        "rate_limit_enabled": rl_enabled == "true",
        "tuning_env": tuning,
    },
    "k6_args": k6_args,
    "host": docker_info,
    "host_details": json.loads(os.environ.get("host_json") or "{}"),
    "images": json.loads(os.environ.get("images_json") or "{}"),
    "schema": os.environ.get("schema_status") or None,
    "seed": {"command": "bench-seed", "env": os.environ.get("BENCH_SEED_ENV") or ""},
}
with open(path, "w", encoding="utf-8") as fh:
    json.dump(doc, fh, indent=2)
PY
}

sample_compose_stats() {
  local stats_file=$1
  # Resolve actual running container IDs for this Compose project dynamically (no hard-coded project name).
  local ids
  ids=$(compose ps -q)
  [ -n "$ids" ] || return 0
  docker stats --no-stream --format '{{.Name}} cpu={{.CPUPerc}} mem={{.MemUsage}}' $ids >> "$stats_file" 2>/dev/null || true
  echo "---" >> "$stats_file"
}

for n in $(seq "$start" $((start + runs - 1))); do
  run_id="$scenario$tag-$n"
  label="$exp/$run_id"
  base="$out/$run_id"
  manifest="$base.manifest.json"
  if [ -e "$manifest" ] || [ -e "$base.json" ]; then
    echo "run already exists: $label; choose RUN_TAG or RUN_START" >&2
    exit 1
  fi
  started_utc=$(date -u +%FT%TZ)
  echo "== $label"

  # Write manifest BEFORE starting the run so interrupted runs still preserve full context.
  write_manifest "$manifest" "$run_id" "$started_utc" "" "running" "" "" "" "false"

  compose stop nginx "${workers[@]}" "${apis[@]}" >/dev/null 2>&1 || true
  # Bench database only: drop and recreate the schema (never point this script at a non-bench DB).
  compose exec -T bench-postgres psql -q -U scalingsale -d scalingsale_bench \
    -c "SET client_min_messages = warning; DROP SCHEMA public CASCADE; CREATE SCHEMA public;" >/dev/null
  compose run --rm --no-deps --entrypoint migrate api1 up >/dev/null
  schema_status=$(compose run --rm --no-deps --entrypoint schema-check api1 2>/dev/null | tail -1); export schema_status
  compose exec -T redis redis-cli FLUSHDB >/dev/null
  compose run --rm --no-deps -e ALLOW_BENCH_SEED=true ${BENCH_SEED_ENV:-} --entrypoint bench-seed api1
  compose up -d --force-recreate "${apis[@]}" "${workers[@]}" nginx >/dev/null

  # Wait for every API instance directly (not the first answer through the gateway).
  for api in "${apis[@]}"; do
    ready=no
    for _ in $(seq 1 120); do
      compose exec -T nginx wget -q -O /dev/null "http://$api:4000/api/health/ready" 2>/dev/null && { ready=yes; break; }
      sleep 1
    done
    if [ "$ready" != yes ]; then
      echo "$api did not become ready" >&2
      compose logs --no-color --tail=80 "$api" > "$base.startup.log" 2>&1 || true
      write_manifest "$manifest" "$run_id" "$started_utc" "$(date -u +%FT%TZ)" "startup_failed" "" "" "" "false"
      exit 1
    fi
  done

  # Verify clean invariants BEFORE load.
  if ! compose run --rm --no-deps --entrypoint verify-invariants api1 > "$base.pre-oracle.txt" 2>&1; then
    echo "pre-load oracle FAILED, see $base.pre-oracle.txt" >&2
    write_manifest "$manifest" "$run_id" "$started_utc" "$(date -u +%FT%TZ)" "pre_oracle_failed" "" "1" "" "false"
    exit 1
  fi

  # Collect initial stats sample before k6 so we know container stats capture works.
  : > "$base.stats.txt"
  sample_compose_stats "$base.stats.txt"
  ( while true; do sleep 5; sample_compose_stats "$base.stats.txt"; done ) &
  sampler=$!

  set +e
  compose run --rm --no-deps --user "$(id -u):$(id -g)" -e LABEL="$label" "${k6env[@]}" k6 run --quiet "/scripts/$scenario.js" | tee "$base.txt"
  k6status=${PIPESTATUS[0]}
  set -e
  kill "$sampler" 2>/dev/null || true
  wait "$sampler" 2>/dev/null || true

  echo "thresholds $([ "$k6status" = 0 ] && echo passed || echo "failed (k6 exit $k6status)")" | tee -a "$base.txt"

  set +e
  compose run --rm --no-deps --entrypoint verify-invariants api1 > "$base.oracle.txt" 2>&1
  oracle_status=$?
  set -e

  db_orders=$(compose exec -T bench-postgres psql -t -A -U scalingsale -d scalingsale_bench -c "SELECT COUNT(*) FROM orders;" 2>/dev/null || echo "")
  echo "db_orders_count=$db_orders" >> "$base.oracle.txt"

  run_valid=true
  final_status="completed"
  if [ "$k6status" != 0 ] || ! python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$base.json" 2>/dev/null; then
    echo "run INVALID: k6 failed or JSON summary is missing/invalid" >&2
    run_valid=false
    final_status="k6_or_summary_failed"
    failed_runs=$((failed_runs + 1))
  fi
  if [ "$oracle_status" != 0 ]; then
    echo "oracle: VIOLATIONS or ERROR (exit $oracle_status), see $base.oracle.txt" >&2
    run_valid=false
    final_status="oracle_failed"
    failed_runs=$((failed_runs + 1))
  else
    echo "oracle: all invariants hold (db_orders=$db_orders)"
  fi

  # Check unexpected_status in k6 JSON if present.
  if [ -f "$base.json" ]; then
    unexpected=$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(int(d.get("metrics",{}).get("unexpected_status",{}).get("values",{}).get("count",0)))' "$base.json" 2>/dev/null || echo 0)
    if [ "${unexpected:-0}" -gt 0 ]; then
      echo "run INVALID: unexpected_status=$unexpected" >&2
      run_valid=false
      final_status="unexpected_status"
      failed_runs=$((failed_runs + 1))
    fi
  fi

  write_manifest "$manifest" "$run_id" "$started_utc" "$(date -u +%FT%TZ)" "$final_status" "$k6status" "$oracle_status" "$db_orders" "$run_valid"
done

if [ "$failed_runs" -gt 0 ]; then
  echo "benchmark finished with $failed_runs invalid/failed run(s)" >&2
  exit 1
fi
