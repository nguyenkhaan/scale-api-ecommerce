# Phase 07 — Đo, tối ưu và mở rộng (Lân)

**Phụ thuộc:** 05 để chạy E0; 06 để chạy E1. **Mục tiêu:** `PERF-01–09`, `LOAD-01–10`, `DEC-14/15`.

**Trạng thái 06/12/2026 (nhánh `feat/phase-07-performance`):**

- Đã có lab benchmark, k6 cho LOAD-01/02/03/04/05/09, Redis cache catalog, rate limit theo nhóm route và TEST-22/23.
- Đã đo E0, E2, E3 và E4. Kết quả: [benchmark-phase-07.md](../../technical/benchmark-phase-07.md).
- E1 chờ outbox/RabbitMQ của Phase 06.

## Step 1 — E0 và tối ưu BE

- [x] BE: viết k6 workloads, seed/reset/oracle; đo E0 chỉ sau TEST-01–25, lưu commit/tài nguyên/pool/latency theo outcome.
  - Đã có: `tests/load/`, `cmd/bench-seed`, `run-bench.sh` (reset, seed, k6, `verify-invariants`, CPU/RAM từng container).
  - Toàn bộ `go test ./...` đạt trên PostgreSQL local trước khi đo. Đã sửa test sửa migration làm hỏng dây chuyền 77 test trên `dev`.
- [x] FE: kiểm hành trình demo trên bản benchmark, đảm bảo UI không retry bằng key mới khi kết quả chưa rõ.
  - Checkout giữ intent (cùng key) khi 429/5xx/timeout. 503 catalog báo "tạm thời", không báo hết hàng.
- [x] Kiểm: ít nhất 3 lần/cấu hình, tách đủ hàng và khan hiếm; chốt OPEN-01 từ E0.
  - OPEN-01: LOAD-01 ở 25 đơn/s, pool DB tổng 10.

## Step 2 — E1 và E2

- [ ] BE: so E1 sau outbox/RabbitMQ (chờ Phase 06).
  - Phần còn lại đã làm: tối ưu pool đo riêng (`DB_MAX_OPEN_CONNS`), E2 với 1 và 2 API instance.
- [x] FE: kiểm session và checkout khi request qua các instance.
  - LOAD-05 retry cùng key qua NGINX round robin: `replay_mismatch = 0`.
- [x] Kiểm: oracle INV sau mỗi run, lock/pool wait; từng thay đổi đo riêng (E2 pool 10 so với pool 5).

## Step 3 — E3/E4

- [x] BE: Redis cache chỉ cho catalog công khai, fallback hữu hạn; rate limit theo nhóm route; đo E3 đọc hỗn hợp và E4 quá tải.
- [x] FE: xử lý 429/retry guidance, cache cũ được backend sửa, không tự coi lỗi hệ thống là hết hàng.
- [ ] Checkpoint còn mở:
  - Đã xong: `TEST-22/23`, LOAD-04/09, cache outage (test), p95/p99 và lỗi hệ thống theo tải tham chiếu.
  - Chờ E1: chốt OPEN-03.
  - Chưa có workload k6: LOAD-06/07/08/10 và đo DEC-15.
  - Đã đo công suất E3 (pool 5/instance): 30 đơn/s, gần bằng E0. Chạy lại LOAD-09 với ngân sách checkout 30/s, giỏ 165/s (22 → 88 → 22 đơn/s, 3 lần E4, 0 vi phạm INV).
    - Khi quá tải, E4 vẫn nhận ít đơn hơn E2 (728–805 so với 2 292). Bù lại, p95 của lượt được nhận là 0,39–0,51 s so với 3,4 s, và E4 hồi phục ngay.
    - Ngân sách checkout không bị chạm; mọi 429 nằm ở nhóm giỏ vì giới hạn tính theo từng request của hành trình nhiều bước.
  - Còn mở: giới hạn ở bước vào hành trình (hoặc không tính request xóa dòng giỏ) rồi đo lại E4; đo lớp theo phiên/IP bằng tải.
