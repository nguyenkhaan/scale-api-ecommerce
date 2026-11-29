# Phase 05 — Thanh toán mô phỏng và vòng đời đơn (Lân)

**Phụ thuộc:** 04; chốt TECH-02 và OPEN-02 trước nghiệm thu. **Mục tiêu:** `FR-030–040`, `INV-06–08/11/12`, `TEST-11–19/25`.

**Trạng thái kiểm tra 22/11/2026:** Step 1–2 triển khai xong trên nhánh `feat/phase-05-payment-lifecycle`, làm song song với Phase 04 (checkout chưa merge): test và e2e tạo đơn chờ thanh toán bằng SQL đúng như checkout để lại. TECH-02 đã chốt (ADR-008); OPEN-02 vẫn mở. Backend 175 test (PostgreSQL), frontend 177 test, e2e qua API 28/28 bước, đã chạy hành trình thanh toán/hủy trên trình duyệt. Sau review đã sửa: deadlock giữa xác nhận đơn và checkout (khóa dòng giỏ trước inventory), xác nhận sau hạn khi chờ khóa (kiểm lại bằng `clock_timestamp()`), phiên thanh toán tạo trong lúc đơn đang bị hủy, worker kẹt sau đơn lỗi.

**Rà soát mã nguồn 26/11/2026 (nhánh `dev`):** `7/9`. Đã merge vào `dev` (PR #10). Route, `cmd/expiry-worker` và các trang FE `/orders`, `/orders/:id`, `/orders/:id/payment`, `/admin/payment-simulator` đều có. Schema checkout đã được repair bằng migration `00011`/`00012`; browser đã xác nhận hành trình catalog → giỏ → preview → đặt đơn pending → hủy ở 390×844. Metrics Prometheus và checkpoint toàn bộ `TEST-01–25` vẫn còn.

**Cập nhật 28/11/2026 (nhánh `feat/phase-05-baseline`):** `8/9`. Mọi hạng mục Step 1–3 có bằng chứng, trừ checkpoint chung `TEST-01–25`: `TEST-22/23` chờ Phase 07 và race test cần chạy trên máy có gcc. OPEN-02 vẫn mở.

## Step 1 — Phiên và callback

- [x] BE: một payment session/đơn; simulator tạo success/failure/delay/duplicate; callback xác thực nguồn, phiên, tiền, event ID và lưu bền vững.
  - Bằng chứng: `POST /orders/{id}/payment-session` trả phiên cũ khi gọi lại, không gia hạn; callback ký HMAC-SHA256 có timestamp (ADR-008), lưu event trước khi trả 202; simulator gửi qua HTTP tới callback thật với delay/lặp/mất callback/sai chữ ký/sai số tiền.
- [x] FE: mở lại cùng phiên, theo dõi trạng thái từ order API; điều khiển simulator chỉ hiện ở môi trường test đúng quyền.
  - Bằng chứng: trang `/orders/:id/payment` poll trạng thái đơn mỗi 2 giây; `/admin/payment-simulator` chỉ cho admin, backend chỉ bật simulator ở dev/test.
- [x] Kiểm: `TEST-11/12/17/18`, event lặp/sai/mâu thuẫn không trừ tồn thêm.
  - Bằng chứng: `test/payment_callback_test.go`, `payment_callback_security_test.go`; e2e: gửi thành công 3 lần chỉ trừ tồn 1 lần; sai chữ ký được lưu `rejected` nhưng sự kiện thật cùng ID vẫn xác nhận được.

## Step 2 — Kết thúc reservation

- [x] BE: một đường transition có guard cho confirmed/failed/cancelled/expired; worker quét batch từ PostgreSQL, chạy lại an toàn; case đối soát cho success muộn.
  - Bằng chứng: `order.Finish` là đường duy nhất kết thúc đơn, khóa theo thứ tự của data-model, đơn quá hạn theo giờ database luôn thành `expired`; `cmd/expiry-worker` dùng `FOR UPDATE SKIP LOCKED`, mỗi đơn một transaction ngắn.
- [x] FE: danh sách/chi tiết đơn, hủy hợp lệ, hiển thị expired dù worker chưa cập nhật và trạng thái cần đối soát.
  - Bằng chứng: `/orders`, `/orders/:id` dùng `payable` và `reconciliation_required` từ server.
- [x] Kiểm: `TEST-13–16/19/25`, callback đối đầu hủy/hết hạn, restart và nhiều worker; oracle INV-06–08/12.
  - Bằng chứng: `test/order_lifecycle_test.go` (xác nhận và hủy đồng thời chỉ một bên thắng; chỉ xóa dòng giỏ chưa sửa), `order_api_cancel_test.go`, `order_expiry_test.go` (3 worker, 36 đơn, mỗi đơn hết hạn đúng một lần), `payment_callback_race_test.go`; oracle INV-02/03/08/09/10/11 sau mỗi kịch bản.

## Step 3 — Baseline đúng nghiệp vụ

- [x] BE: hoàn thiện metrics order/payment/expiry, seed/reset và oracle SQL đầy đủ.
  - Oracle: `internal/verification` có một query cho mỗi `INV-01–12`, chạy trong snapshot read-only `REPEATABLE READ`; test dùng qua `requireInvariants`/`lifecycleRequireInvariants`, lab/benchmark dùng `go run ./cmd/verify-invariants` (exit 1 khi vi phạm). `test/invariant_oracle_test.go` chứng minh 12 oracle xanh sau thanh toán + hủy và bắt được dữ liệu hỏng (reserved lệch, on_hand ngoài ledger, xác nhận không có payment event, dòng flash sale thiếu usage).
  - Metrics: `github.com/prometheus/client_golang v1.25.0`, `/metrics` chỉ trên listener nội bộ (`METRICS_ADDR`, `EXPIRY_WORKER_METRICS_ADDR`), không có trên cổng API. Có latency HTTP theo route template, checkout theo outcome/code, chuyển trạng thái đơn theo trigger (đếm sau commit), payment event theo result, chu kỳ expiry (scanned/lost race/lỗi/backlog/lateness) và pool PostgreSQL. Danh sách ở [architecture.md](../../technical/architecture.md#quan-sát); lock wait/deadlock để Phase 07.
  - Seed: từ chối chạy khi còn đơn pending giữ hàng của SKU fixture (khóa dòng inventory trước nên kiểm tra nguyên tử); `quota_sold`/`sold_quantity` giữ đúng lịch sử đơn đã xác nhận. `test/seed_order_history_test.go`: seed → đơn giữ hàng (bị từ chối) → đơn đã thanh toán → seed lại, 12 oracle vẫn xanh.
- [x] FE: chạy hành trình khách từ xem hàng tới kết quả đơn; kiểm trạng thái tải/lỗi.
  - Playwright `e2e/catalog-checkout.spec.ts` + `e2e/payment-simulator.spec.ts` (bước chung ở `e2e/support/customer-checkout.ts`): 4/4 pass trên Chrome 390×844 ngày 28/11/2026 với API thật + DB dev — catalog, đặt đơn rồi hủy, và admin gửi sự kiện simulator thành công/thất bại để trang thanh toán của khách tự cập nhật sang "Thanh toán thành công"/"Thanh toán thất bại" theo order API (`confirmed`/`payment_failed`).
- [ ] Checkpoint: `TEST-01–25` qua trong lab, INV-01–12 không vi phạm; mới được đo E0.
  - Đạt: mọi test backend của Phase 05 pass trong `go test ./... -count=1` (224 hàm test, PostgreSQL trên schema cô lập); `gofmt`, `go vet`, `go build` sạch. Máy hiện tại không có C compiler nên chưa chạy được `-race`; cần chạy lại `go test ./... -race` trên máy có gcc trước E0. Frontend typecheck, lint, 199 test và build đạt.
  - Chưa thể đạt trong Phase 05: `TEST-22` (Redis down/stale) và `TEST-23` (rate limit) phụ thuộc cache và rate limit của Phase 07.
  - Oracle trên DB dev (`go run ./cmd/verify-invariants`): INV-02/07/10/12 FAIL, toàn bộ do 64 SKU fixture test `CART-SKU-*` và usage của user `preview-*@example.com` bị test ghi thẳng vào schema public ngày 25/11/2026 (trước khi test dùng schema cô lập). Mọi đơn thật từ checkout/payment, kể cả các đơn e2e mới, đều PASS. Cần dọn các dòng này (có duyệt) trước khi dùng DB dev làm bằng chứng.

**Bằng chứng checkout bổ sung 26/11/2026:** các automated checkout/oracle gates trước đó vẫn pass. Lượt này chạy repair migration tests; live schema xác nhận có `payment_sessions`, `payment_events`, `payment_reconciliations`; Playwright Chrome 390×844 nhận HTTP 201 cho place-order, mở trang pending order và hủy thành công.

## Việc checkout (Phase 04) cần làm để khớp Phase 05

- Ghi `order_items.cart_item_id` và `cart_item_version` của dòng giỏ đã đặt; thiếu thì thanh toán thành công sẽ giữ nguyên giỏ (TEST-25).
- Giữ thứ tự khóa inventory → flash sale item → usage theo ID tăng dần như data-model, vì `order.Finish` dùng cùng thứ tự.
- Migration `00010` thêm `orders.updated_at`, `orders.terminal_at` (NULL khi còn `pending_payment`): đơn mới tạo không cần ghi hai cột này.
