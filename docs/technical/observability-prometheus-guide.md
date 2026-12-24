# Hướng dẫn quan sát chuỗi thời gian bằng Prometheus & `pg_stat_statements` (R19)

Tài liệu này hướng dẫn thu, xem và xuất chuỗi thời gian metric trong lab Docker Compose để phục vụ phân tích điểm nghẽn (PERF-01–09) ở Giai đoạn 2.

- **Bảo mật mạng:** Prometheus chỉ lắng nghe trên `127.0.0.1:9090`; toàn bộ endpoint `/metrics` của API (`:9464`), `outbox-publisher` (`:9465`), `notification-worker` (`:9466`), `expiry-worker` (`:9467`) và RabbitMQ (`:15692`) chỉ mở nội bộ trong mạng Compose, không công khai qua NGINX gateway.

---

## 1. Khởi động và kiểm tra mẫu metric

```bash
# Khởi động cùng profile bench hoặc demo
docker compose --profile bench up -d prometheus

# Kiểm tra target đang được scrape (kỳ vọng api1, bench-worker, outbox-publisher, notification-worker, bench-rabbitmq = UP)
curl -fsS http://127.0.0.1:9090/api/v1/targets | python3 -m json.tool | head -n 40
```

---

## 2. Bộ truy vấn PromQL phục vụ câu hỏi thực nghiệm

| Hạng mục | PromQL |
| --- | --- |
| Độ trễ p95 checkout (`POST /api/orders`) | `histogram_quantile(0.95, sum by (le) (rate(salescale_http_request_duration_seconds_bucket{route="/api/orders"}[30s])))` |
| Độ trễ p95 transaction checkout (theo outcome) | `histogram_quantile(0.95, sum by (le, outcome) (rate(salescale_checkout_tx_duration_seconds_bucket[30s])))` |
| Độ trễ p95 từng chặng trong checkout (`idempotency_claim`, `lock_and_quote`, `persist_order`) | `histogram_quantile(0.95, sum by (le, stage) (rate(salescale_checkout_stage_duration_seconds_bucket[30s])))` |
| Số lượt chạm `lock_timeout`/`statement_timeout` theo chặng | `sum by (stage) (increase(salescale_checkout_lock_timeouts_total[5m]))` |
| Kết quả checkout theo outcome | `sum by (outcome) (rate(salescale_checkout_requests_total[30s]))` |
| Kết nối DB đang dùng / mở | `go_sql_in_use_connections{db_name="salescale"}` và `go_sql_open_connections{db_name="salescale"}` |
| Tốc độ chờ DB pool & tổng thời gian chờ | `rate(go_sql_wait_count_total{db_name="salescale"}[30s])` và `rate(go_sql_wait_duration_seconds_total{db_name="salescale"}[30s])` |
| Tỷ lệ cache hit/miss catalog (E3) | `sum by (result) (rate(salescale_catalog_cache_requests_total[30s]))` |
| Quyết định rate limit theo nhóm (E4) | `sum by (group, decision) (rate(salescale_rate_limit_decisions_total[30s]))` |
| Tồn đọng đơn quá hạn (DEC-15) | `salescale_expiry_backlog` |
| Tồn đọng outbox & tuổi event cũ nhất (LOAD-10) | `salescale_outbox_pending` và `salescale_outbox_oldest_pending_age_seconds` |
| Độ trễ giao thông báo p95 (OPEN-03) | `histogram_quantile(0.95, sum by (le) (rate(salescale_notification_delivery_lag_seconds_bucket[30s])))` |
| Hàng đợi RabbitMQ ready / unacked | `sum(rabbitmq_queue_messages_ready)` và `sum(rabbitmq_queue_messages_unacked)` |

---

## 3. Xuất chuỗi metric gắn với `run ID`

Sau khi kết thúc một lượt đo trong khoảng `[start_unix, end_unix]`:

```bash
bash scripts/export-prometheus-run.sh \
  tests/load/results/<EXP>/<RUN_ID>.prom.json \
  "$START_TS" "$END_TS" 5s
```

File `.prom.json` lưu toàn bộ chuỗi mẫu 5 giây của các chỉ số trên, đi kèm với manifest, file k6 `.json`, `.stats.txt` và `.oracle.txt` của cùng `run ID`.

---

## 4. Kích hoạt extension `pg_stat_statements` trong `bench-postgres`

`bench-postgres` đã nạp sẵn `shared_preload_libraries=pg_stat_statements`. Sau mỗi lần reset schema + migrate trước khi đo:

```sql
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SELECT pg_stat_statements_reset();
```

Sau khi kết thúc bài đo, thu top truy vấn tốn thời gian nhất:

```sql
SELECT calls,
       round(total_exec_time::numeric, 2) AS total_ms,
       round(mean_exec_time::numeric, 2) AS mean_ms,
       rows,
       left(query, 140) AS query_sample
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 20;
```
