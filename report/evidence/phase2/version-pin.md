# Phiên bản đo Giai đoạn 2

| Hạng mục | Giá trị |
| --- | --- |
| Commit | `6058c55` (nhánh `dev`, cây mã sạch) |
| Image ứng dụng | `sha256:c433f7d0c01e…` dùng chung cho api1, api2, bench-worker, outbox-publisher, notification-worker (build từ `app/backend/Dockerfile`) |
| Image nền | `postgres:17-alpine` `84962f84a57f`, `redis:7.4-alpine` `7f7d30b7fdd0`, `rabbitmq:4-management` `55a4d0c7057d`, `nginx:1.27-alpine` `65645c7bb6a0`, `grafana/k6:1.3.0` `3ddc8b1a33a2` |
| Migration | 15 (`schema-check`: tương thích, 16 bảng) |
| Dữ liệu seed | `bench-seed`: 1 000 khách, 100 sản phẩm × 2 SKU (tồn 1 000 000), sale 5 SKU × 50 suất, 240 phút |
| Máy | Intel Core i7-1355U, 12 luồng, 15 GiB RAM, EndeavourOS, kernel 7.3.11, Docker 29.10.2 |
| Tài nguyên ghim trong Compose | PostgreSQL 2 CPU / 1 GB, mỗi API 1 CPU / 512 MB, Redis 0,5 CPU, k6 4 CPU **chạy cùng máy** |
| Chu kỳ expiry worker | 5 s (`EXPIRY_WORKER_INTERVAL` trong Compose) |

Mỗi lần chạy `tests/load/run-bench.sh` build lại mọi image ứng dụng và ghi vào manifest: commit, trạng thái dirty, ID image của từng service, digest image nền, phiên bản schema, lệnh seed, cấu hình pool/cache/rate limit và thông tin máy.

Smoke kiểm quy trình: `load-01-spread-p2smoke2-1` (E0, 10 đơn/s, giữ 30 s): 301 đơn trong pha giữ tải, p95 17,2 ms, 0 % lỗi hệ thống, oracle trước/sau sạch, manifest hợp lệ. Không dùng làm số đo.
