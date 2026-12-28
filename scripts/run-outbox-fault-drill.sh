#!/usr/bin/env bash
# Runs LOAD-10 (Phương án A: HEAD with transactional outbox) while stopping bench-rabbitmq during the
# middle `outage` phase, restarting it for `recovery`, waiting for backlog drain, and measuring:
#   - checkout latency & errors during broker outage
#   - outbox published vs pending counts
#   - notification delivery lag (p50/p95/p99/max) for OPEN-03
#   - duplicate/missing notification verification + INV-01..12 oracle
#
#   scripts/run-outbox-fault-drill.sh [phase_seconds=45] [drain_wait_seconds=30]
set -euo pipefail

phase_sec=${1:-45}
drain_wait=${2:-30}

export API_INSTANCES=2 CATALOG_CACHE_ENABLED=true RATE_LIMIT_ENABLED=false
profiles=(--profile bench --profile bench-scale --profile bench-tools)
compose() { docker compose "${profiles[@]}" "$@"; }

out="tests/load/results/LOAD-10"
mkdir -p "$out"
run_id="load-10-outbox-$(date -u +%Y%m%dT%H%M%SZ)"

compose up -d --wait bench-postgres redis bench-rabbitmq
compose up -d api1 api2 bench-worker outbox-publisher notification-worker nginx

(
  sleep "$phase_sec"
  echo "[load-10] stopping bench-rabbitmq at $(date -u +%FT%TZ)"
  compose stop bench-rabbitmq
  sleep "$phase_sec"
  echo "[load-10] starting bench-rabbitmq at $(date -u +%FT%TZ)"
  compose start bench-rabbitmq
) &
injector=$!

set +e
compose run --rm --no-deps --user "$(id -u):$(id -g)" -e LABEL="LOAD-10/$run_id" -e PHASE="${phase_sec}s" \
  k6 run --quiet /scripts/load-10-outbox.js | tee "$out/$run_id.txt"
k6_exit=${PIPESTATUS[0]}
set -e

wait "$injector"

echo "[load-10] waiting ${drain_wait}s for outbox/notification backlog to drain..."
sleep "$drain_wait"

compose exec -T bench-postgres psql -U scalingsale -d scalingsale_bench -v ON_ERROR_STOP=1 -c "
  SELECT
    (SELECT COUNT(*) FROM outbox_events) AS outbox_total,
    (SELECT COUNT(*) FROM outbox_events WHERE published_at IS NOT NULL) AS outbox_published,
    (SELECT COUNT(*) FROM outbox_events WHERE published_at IS NULL) AS outbox_pending,
    (SELECT COUNT(*) FROM notifications) AS notifications_total,
    (SELECT COUNT(DISTINCT event_id) FROM notifications) AS notifications_distinct_events;

  SELECT
    COUNT(*) AS delivered_samples,
    round(percentile_cont(0.50) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (n.created_at - o.occurred_at)))::numeric, 3) AS p50_lag_s,
    round(percentile_cont(0.95) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (n.created_at - o.occurred_at)))::numeric, 3) AS p95_lag_s,
    round(percentile_cont(0.99) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (n.created_at - o.occurred_at)))::numeric, 3) AS p99_lag_s,
    round(MAX(EXTRACT(EPOCH FROM (n.created_at - o.occurred_at)))::numeric, 3) AS max_lag_s
  FROM notifications n
  JOIN outbox_events o ON o.event_id = n.event_id;
" | tee "$out/$run_id.outbox.txt"

compose run --rm --no-deps --entrypoint verify-invariants api1 > "$out/$run_id.oracle.txt" 2>&1
oracle_exit=$?

echo "outbox_drill k6_exit=$k6_exit oracle_exit=$oracle_exit" | tee -a "$out/$run_id.txt"
exit "$oracle_exit"
