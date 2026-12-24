#!/usr/bin/env bash
# Collects PostgreSQL query, lock, and table/index diagnostics from the lab bench-postgres container
# for PERF-01/02 bottleneck analysis (R18). Never modifies application tables or logs PII.
#
#   scripts/collect-db-diagnostics.sh --reset               # ensure extension & reset pg_stat_statements before a run
#   scripts/collect-db-diagnostics.sh <output.db-diag.txt>  # collect snapshot after a run
set -euo pipefail

mode=${1:?usage: scripts/collect-db-diagnostics.sh --reset | <output.db-diag.txt>}
compose_service=${BENCH_PG_SERVICE:-bench-postgres}
pg_user=${BENCH_PG_USER:-scalingsale}
pg_db=${BENCH_PG_DB:-scalingsale_bench}

psql_exec() {
  docker compose --profile bench exec -T "$compose_service" psql -U "$pg_user" -d "$pg_db" -v ON_ERROR_STOP=1 "$@"
}

if [ "$mode" = "--reset" ]; then
  psql_exec -q -c "CREATE EXTENSION IF NOT EXISTS pg_stat_statements; SELECT pg_stat_statements_reset(); SELECT pg_stat_reset();" >/dev/null
  echo "pg_stat_statements and pg_stat counters reset on $compose_service/$pg_db"
  exit 0
fi

out_file="$mode"
mkdir -p "$(dirname "$out_file")"

{
  echo "# SaleScale PostgreSQL Diagnostics (R18)"
  echo "captured_at_utc=$(date -u +%FT%TZ)"
  echo "service=$compose_service db=$pg_db"
  echo "note=pg_stat_statements times are in milliseconds; window is since last --reset"
  echo

  echo "## 1. Database transaction, deadlock, and cache hit summary (pg_stat_database)"
  psql_exec -c "
    SELECT datname, numbackends, xact_commit, xact_rollback, deadlocks, conflicts,
           blks_hit, blks_read,
           CASE WHEN blks_hit + blks_read > 0
                THEN round(100.0 * blks_hit / (blks_hit + blks_read), 2)
                ELSE 100.0 END AS buffer_hit_pct
    FROM pg_stat_database WHERE datname = current_database();
  "

  echo "## 2. Top 25 queries by total_exec_time (ms)"
  psql_exec -c "
    SELECT calls,
           round(total_exec_time::numeric, 2) AS total_ms,
           round(mean_exec_time::numeric, 2) AS mean_ms,
           round(max_exec_time::numeric, 2) AS max_ms,
           rows,
           shared_blks_hit,
           shared_blks_read,
           left(regexp_replace(query, E'\\s+', ' ', 'g'), 140) AS query_sample
    FROM pg_stat_statements
    WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
    ORDER BY total_exec_time DESC
    LIMIT 25;
  "

  echo "## 3. Top 15 queries by call count (surfaces session lookups & per-line loops)"
  psql_exec -c "
    SELECT calls,
           round(total_exec_time::numeric, 2) AS total_ms,
           round(mean_exec_time::numeric, 2) AS mean_ms,
           rows,
           left(regexp_replace(query, E'\\s+', ' ', 'g'), 140) AS query_sample
    FROM pg_stat_statements
    WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
    ORDER BY calls DESC
    LIMIT 15;
  "

  echo "## 4. Table scan & tuple activity (pg_stat_user_tables)"
  psql_exec -c "
    SELECT relname, seq_scan, idx_scan, n_tup_ins, n_tup_upd, n_tup_del, n_live_tup, n_dead_tup
    FROM pg_stat_user_tables
    ORDER BY (COALESCE(seq_scan, 0) + COALESCE(idx_scan, 0)) DESC
    LIMIT 20;
  "

  echo "## 5. Active lock waits snapshot (pg_stat_activity + pg_locks)"
  psql_exec -c "
    SELECT state, wait_event_type, wait_event, count(*) AS sessions
    FROM pg_stat_activity
    WHERE datname = current_database()
    GROUP BY state, wait_event_type, wait_event
    ORDER BY sessions DESC;
  "
} > "$out_file"

echo "saved PostgreSQL diagnostics to $out_file"
