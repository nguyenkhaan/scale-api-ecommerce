#!/usr/bin/env bash
# Measures DEC-15 per reservation on bench-postgres after an unpaid-order workload (load-expiry-dec15.js)
# has passed its authentic 5-minute expires_at deadline + 35s grace window.
#
#   scripts/verify-dec15-expiry.sh [output.dec15.txt]
#
# Note: released_at is written inside the expiry transaction via clock_timestamp() right before commit;
# commit latency is not included. Cancelled and confirmed orders are excluded from the expiry ratio,
# while still-stuck overdue pending_payment reservations ARE included in the denominator.
set -euo pipefail

out_file=${1:-tests/load/results/dec15-report.txt}
compose_service=${BENCH_PG_SERVICE:-bench-postgres}
pg_user=${BENCH_PG_USER:-scalingsale}
pg_db=${BENCH_PG_DB:-scalingsale_bench}

mkdir -p "$(dirname "$out_file")"

psql_exec() {
  docker compose --profile bench exec -T "$compose_service" psql -U "$pg_user" -d "$pg_db" -v ON_ERROR_STOP=1 "$@"
}

{
  echo "# DEC-15 Reservation Expiry Release Verification"
  echo "captured_at_utc=$(date -u +%FT%TZ)"
  echo "limitation=released_at is recorded via clock_timestamp() inside the expiry transaction prior to commit"
  echo

  psql_exec -c "
    WITH overdue_reservations AS (
      SELECT r.id,
             o.id AS order_id,
             o.status AS order_status,
             r.status AS reservation_status,
             o.expires_at,
             r.released_at,
             CASE
               WHEN o.status = 'expired' AND r.status = 'released' AND r.released_at IS NOT NULL
                 THEN GREATEST(0, EXTRACT(EPOCH FROM (r.released_at - o.expires_at)))
               ELSE NULL
             END AS lateness_seconds
      FROM inventory_reservations r
      JOIN order_items oi ON oi.id = r.order_item_id
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status = 'expired'
         OR (o.status = 'pending_payment' AND o.expires_at <= now())
    )
    SELECT
      COUNT(*) AS total_overdue_reservations,
      COUNT(*) FILTER (WHERE lateness_seconds IS NOT NULL AND lateness_seconds <= 30.0) AS released_within_30s,
      COUNT(*) FILTER (WHERE order_status = 'pending_payment' OR reservation_status = 'active') AS stuck_overdue_reservations,
      CASE WHEN COUNT(*) > 0
           THEN round(100.0 * COUNT(*) FILTER (WHERE lateness_seconds IS NOT NULL AND lateness_seconds <= 30.0) / COUNT(*), 2)
           ELSE 0.0 END AS pct_within_30s,
      round(percentile_cont(0.50) WITHIN GROUP (ORDER BY lateness_seconds)::numeric, 3) AS p50_lateness_s,
      round(percentile_cont(0.95) WITHIN GROUP (ORDER BY lateness_seconds)::numeric, 3) AS p95_lateness_s,
      round(percentile_cont(0.99) WITHIN GROUP (ORDER BY lateness_seconds)::numeric, 3) AS p99_lateness_s,
      round(MAX(lateness_seconds)::numeric, 3) AS max_lateness_s
    FROM overdue_reservations;
  "
} | tee "$out_file"

# Machine-readable gate check: >= 95% within 30s and 0 stuck overdue reservations.
gate=$(psql_exec -t -A -F ',' -c "
  WITH overdue AS (
    SELECT o.status AS order_status, r.status AS res_status,
           CASE WHEN o.status = 'expired' AND r.status = 'released' AND r.released_at IS NOT NULL
                THEN GREATEST(0, EXTRACT(EPOCH FROM (r.released_at - o.expires_at)))
                ELSE NULL END AS lateness_s
    FROM inventory_reservations r
    JOIN order_items oi ON oi.id = r.order_item_id
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status = 'expired' OR (o.status = 'pending_payment' AND o.expires_at <= now())
  )
  SELECT COUNT(*),
         COUNT(*) FILTER (WHERE order_status = 'pending_payment' OR res_status = 'active'),
         CASE WHEN COUNT(*) > 0
              THEN round(100.0 * COUNT(*) FILTER (WHERE lateness_s IS NOT NULL AND lateness_s <= 30.0) / COUNT(*), 2)
              ELSE 0 END
  FROM overdue;
")

IFS=',' read -r total stuck pct <<< "$gate"
echo "dec15_summary total=$total stuck=$stuck pct_within_30s=$pct" | tee -a "$out_file"

python3 - "$total" "$stuck" "$pct" <<'PY'
import sys
total, stuck, pct = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3])
if total == 0:
    print("DEC-15 FAIL: no expired/overdue reservations found", file=sys.stderr)
    sys.exit(1)
if stuck > 0 or pct < 95.0:
    print(f"DEC-15 FAIL: stuck={stuck}, pct_within_30s={pct}% (< 95%)", file=sys.stderr)
    sys.exit(1)
print(f"DEC-15 PASS: {pct}% released within 30s, stuck={stuck}")
PY
