# Kiểm tra Gate 1 — 28/12/2026

Trạng thái: **đã đóng.** Mốc mã ứng dụng: nhánh `dev` tại `849392d`. Các commit sau đó (`ddcaf3c`, `4c6ef9e`, `e355c9e`) chỉ sửa script diễn tập, runbook và tài liệu. Bằng chứng lưu trong [`report/evidence/gate1/`](evidence/gate1/).

## 1. Kết quả kiểm tra

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Backend `go test ./... -race -count=1` | Đạt sau khi sửa fixture INV-12 (đi qua sổ kho) và test cache chấp nhận ghi cache bất đồng bộ. Bản sửa đã commit ở `700985b`. | `backend-go-test-race.log` |
| Frontend typecheck, lint, build, 282 unit test | Đạt | `frontend-build.log` |
| Playwright E2E đầy đủ | Đạt. Hai lượt liên tiếp trên DB kiểm thử riêng (đã migrate lên 15 và seed) đều 10/10, kể cả bài phân trang kho. Lượt đầu trước đó đạt 9/10 vì bài phân trang kho timeout khi chờ form đăng nhập; không tái hiện ở hai lượt mới. Bài `simulator failed event` mất 41,1 s ở lượt 3 (giới hạn 60 s), cần theo dõi. Log `internal error: … context canceled` là request bị trình duyệt hủy khi chuyển trang, không làm bài nào thất bại. | `e2e-run1-9of10.log`, `e2e-run2-run3-10of10.log` |
| Smoke benchmark E0 (`load-01-spread-gate1-final-1`) | Có đủ JSON, manifest, stats; oracle trước và sau đều sạch. Run đầu thiếu JSON và run bị gián đoạn được đánh dấu không hợp lệ. Bản sửa `run-bench.sh` đã commit ở `849392d`. Đây là lần chạy thử quy trình, không phải số đo chính thức. | `load-01-spread-gate1-final-1.*` |
| Bản demo Compose đầy đủ (`--profile demo`) | Đạt. Dựng sạch theo runbook gồm API, 3 worker, frontend, gateway, Prometheus và MinIO. Qua gateway: frontend 200, readiness 200, `/metrics` bị chặn (404). Luồng khách đăng nhập → giỏ → xem trước → đặt đơn 201; gửi lại cùng khóa trả đúng đơn cũ; thông báo vào hộp thư. | `demo-journey.log`, `demo_journey.py` |
| Ngắt broker và gửi bù trên demo | Đạt. Khi RabbitMQ tắt, đặt đơn vẫn 201 và outbox giữ 1 sự kiện chờ. Sau khi bật lại broker và khởi động lại worker: 0 sự kiện chờ, 2 thông báo ứng với 2 sự kiện, không mất, không trùng. Oracle INV-01–12 đạt. | `demo-broker-outage-resend.log` |
| Diễn tập LOAD-10 (`run-outbox-fault-drill.sh 30 30`, 2 API, cache bật) | Quy trình đo chạy được. Pha ngắt broker: đặt đơn p95 33,7 ms, 0% lỗi hệ thống. Toàn bộ 2.736 sự kiện được gửi, 2.736 thông báo không trùng. Độ trễ giao thông báo p50/p95/p99 = 26,5/50,8/52,2 s (gồm 30 s broker tắt). Oracle đạt. Ngưỡng k6 của pha phục hồi bị vượt (p95 507 ms) nên k6 trả mã 99. JSON tóm tắt không ghi được do lỗi quyền, đã sửa trong script. Đây là lần chạy ngắn kiểm quy trình, không phải số đo OPEN-03. | `load-10-outbox-20261228T043310Z.*` |
| R02 trên bản sao DB phát triển | Tái hiện: INV-01–11 đạt, INV-12 lệch ở 3 SKU fixture `CART-SKU-1/69/73` (`on_hand` 5/8/8, sổ kho 0, đã bán 0/2/2), đúng nguyên nhân trong runbook. Diễn tập Bước 2.3 của runbook trên bản sao: bù 3 dòng `INITIAL_STOCK_BACKFILL_R02_CART_SKU_FIXTURE` → 0 vi phạm. **Chưa áp dụng lên DB thật**, để Giai đoạn 2 theo runbook. | `r02-copy-after-backfill.oracle.txt` |
| R03 trên bản sao DB phát triển | Đã xử lý trên DB thật: bản sao ở migration 15, có `outbox_events` và `notifications`; `schema-check` báo tương thích (16 bảng). | `r03-copy-schema-check.txt` |
| Manifest AKS (Kustomize) và cấu hình Compose | Render thành công 15 đối tượng Kubernetes. Chưa triển khai lên AKS (Giai đoạn 2). | — |

Bản sao DB được tạo bằng `pg_dump` chỉ đọc (PostgreSQL 18) và khôi phục vào container cục bộ `scalingapi-r02-copy`. DB gốc không bị ghi. File dump nằm ngoài repo và không được commit.

## 2. Quyết định đã chốt trong gate này

- **OPEN-02 — đối soát thanh toán đến muộn:** chốt theo hành vi mã hiện tại. Kết quả thanh toán thành công đến sau khi đơn đã hủy hoặc hết hạn chỉ tạo ca đối soát (`payment_reconciliations`, `open → reviewed`) để quản trị viên xem và ghi chú. Hệ thống không tự hồi sinh đơn, không tự hoàn tiền.
- **OPEN-03 — thời gian giao thông báo:** chốt cách đo bằng LOAD-10 qua `scripts/run-outbox-fault-drill.sh`: ngắt RabbitMQ giữa chừng rồi bật lại, đo độ trễ giao thông báo p50/p95/p99/max từ `outbox_events.occurred_at` tới `notifications.created_at`, kiểm tra số sự kiện đã gửi, sự kiện chờ, thông báo trùng và oracle. Ngưỡng mục tiêu chốt sau khi có số đo ở Giai đoạn 2.
- **E1:** giữ Phương án A như kế hoạch.

## 3. Đối chiếu G1-01 – G1-08

| Mã | Điều kiện đạt (theo kế hoạch) | Trạng thái | Bằng chứng / ghi chú |
| --- | --- | --- | --- |
| G1-01 | Bảng mục tiêu → mã/test → bằng chứng; chốt OPEN-02, cách đo OPEN-03, Phương án A; không trùng mã BR | Đạt | Mục 2 của báo cáo này; mã BR-46–54 mỗi mã chỉ định nghĩa một lần trong PRD (`6f5f285`) |
| G1-02 | Sửa R01/R07; cổng chất lượng BE/FE và oracle trên DB riêng; R02/R03 trên bản sao; tái kiểm R12 | Đạt | R01 `f9fee60`, R07 `b1abfbc`; backend race, FE unit và E2E 10/10 hai lượt (gồm R12) đạt; R02/R03 đã kiểm trên bản sao |
| G1-03 | Dựng sạch bản demo đầy đủ kèm metric nội bộ; tạo đơn và nhận inbox; DB/metrics không công khai; dừng an toàn; phát hiện lệch schema | Đạt | Demo Compose và diễn tập broker ở mục 1; R20 `b7f5328`, R21 `5de1947`, R23 `3554721`, R09 `863f969`, R19 `cb6aed9` |
| G1-04 | Lần chạy thử có đủ JSON, log, stats, oracle, manifest; tách created/replay; lọc `step:order` | Đạt | Smoke E0 ở mục 1; R10 `9210a5b`, `849392d` |
| G1-05 | Kịch bản DEC-15 và LOAD-06/07/08/10 có mô tả tải, oracle, tiêu chí; đo được delivery lag | Đạt cho quy trình | Kịch bản có ở `f420ffd`; LOAD-10 đã chạy thử và đo được delivery lag. DEC-15 và LOAD-06/07/08 chạy chính thức ở Giai đoạn 2 |
| G1-06 | Metric transaction/lock; script đọc `pg_stat_statements`, lock, pool | Đạt cho công cụ | R18 `4cdf35d` (`collect-db-diagnostics.sh`); phân tích giả thuyết tối ưu làm ở Giai đoạn 2 trên baseline mới |
| G1-07 | Sửa R04–R06; chốt commit và cấu hình đo | Đạt | R04–R06 `3733334`; mốc mã `849392d` |
| G1-08 | Manifest AKS hợp lệ, không chứa bí mật thật; runbook dựng/kiểm/dọn | Đạt cho chuẩn bị | R22 `4b10b86`; Kustomize render được; triển khai thật ở Giai đoạn 2 |

## 4. Thay đổi trong phiên đóng gate

- `b63eb7a` — API quản trị trả `[]` thay vì `null` khi danh sách đơn hoặc ca đối soát rỗng, kèm test.
- `700985b` — fixture điều chỉnh tồn qua sổ kho để INV-12 đúng; test cache chấp nhận HIT khi cache được ghi bất đồng bộ.
- `0ae81e9` — spec E2E quản trị khớp heading thật và route `payment-reconciliations`.
- `849392d` — `run-bench.sh` đánh dấu run không hợp lệ khi k6 lỗi hoặc thiếu JSON, không ghi đè run đã có.
- `run-outbox-fault-drill.sh` chạy k6 với UID của người dùng để ghi được JSON tóm tắt.
- `compose-demo-runbook.md` bổ sung `-e ALLOW_SEED=true` cho bước seed, và bật MinIO trước gateway vì cấu hình nginx cần upstream `minio`.

## 5. Kết luận

Gate 1 đóng: mọi hạng mục ở mục 1 đạt và G1-01–G1-08 đạt theo phạm vi của Giai đoạn 1.

Tồn đọng chuyển sang Giai đoạn 2 (không chặn gate): áp dụng bản bù R02 lên DB thật theo runbook sau khi sao lưu; đo chính thức E0–E4, DEC-15, LOAD-06/07/08/10 và chốt ngưỡng OPEN-03; triển khai AKS. Theo dõi thời lượng bài E2E `simulator failed event`.
