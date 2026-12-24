#!/usr/bin/env bash
# Exports Prometheus time-series snapshots for a benchmark run window into one JSON file.
#
#   scripts/export-prometheus-run.sh <output.prom.json> <start_unix> <end_unix> [step]
#   Example: scripts/export-prometheus-run.sh tests/load/results/E0/run-01.prom.json 1766560000 1766560180 5s
set -euo pipefail

out_file=${1:?output JSON path required}
start_ts=${2:?start unix timestamp required}
end_ts=${3:?end unix timestamp required}
step=${4:-5s}
prom_url=${PROMETHEUS_URL:-http://127.0.0.1:9090}

mkdir -p "$(dirname "$out_file")"

python3 - "$prom_url" "$start_ts" "$end_ts" "$step" "$out_file" <<'PY'
import json, sys, urllib.parse, urllib.request

prom_url, start_ts, end_ts, step, out_file = sys.argv[1:6]

queries = {
    "api_checkout_p95_seconds": 'histogram_quantile(0.95, sum by (le) (rate(salescale_http_request_duration_seconds_bucket{route="/api/orders"}[30s])))',
    "api_checkout_rps": 'sum by (outcome) (rate(salescale_checkout_requests_total[30s]))',
    "checkout_tx_p95_seconds": 'histogram_quantile(0.95, sum by (le, outcome) (rate(salescale_checkout_tx_duration_seconds_bucket[30s])))',
    "checkout_stage_p95_seconds": 'histogram_quantile(0.95, sum by (le, stage) (rate(salescale_checkout_stage_duration_seconds_bucket[30s])))',
    "checkout_lock_timeouts_rate": 'sum by (stage) (rate(salescale_checkout_lock_timeouts_total[30s]))',
    "db_pool_in_use": 'go_sql_in_use_connections{db_name="salescale"}',
    "db_pool_open": 'go_sql_open_connections{db_name="salescale"}',
    "db_pool_wait_rate": 'rate(go_sql_wait_count_total{db_name="salescale"}[30s])',
    "db_pool_wait_seconds_rate": 'rate(go_sql_wait_duration_seconds_total{db_name="salescale"}[30s])',
    "catalog_cache_rate": 'sum by (result) (rate(salescale_catalog_cache_requests_total[30s]))',
    "rate_limit_decisions": 'sum by (group, decision) (rate(salescale_rate_limit_decisions_total[30s]))',
    "expiry_backlog": 'salescale_expiry_backlog',
    "outbox_pending": 'salescale_outbox_pending',
    "outbox_oldest_age_seconds": 'salescale_outbox_oldest_pending_age_seconds',
    "notification_delivery_lag_p95_seconds": 'histogram_quantile(0.95, sum by (le) (rate(salescale_notification_delivery_lag_seconds_bucket[30s])))',
    "rabbitmq_messages_ready": 'sum(rabbitmq_queue_messages_ready)',
    "rabbitmq_messages_unacked": 'sum(rabbitmq_queue_messages_unacked)',
}

exported = {
    "prometheus_url": prom_url,
    "start": int(start_ts),
    "end": int(end_ts),
    "step": step,
    "series": {},
}

for name, expr in queries.items():
    qs = urllib.parse.urlencode({"query": expr, "start": start_ts, "end": end_ts, "step": step})
    url = f"{prom_url.rstrip('/')}/api/v1/query_range?{qs}"
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        exported["series"][name] = payload.get("data", {}).get("result", [])
    except Exception as exc:
        exported["series"][name] = {"error": str(exc)}

with open(out_file, "w", encoding="utf-8") as fh:
    json.dump(exported, fh, indent=2)
print(f"exported prometheus metrics to {out_file}")
PY
