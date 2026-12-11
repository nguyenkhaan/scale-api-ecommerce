# Kiểm chứng Phase 06 Step 3 — Cổng P1 — 11/12/2026

## Phạm vi

Nhánh `dev`, commit `bcc308a`–`254e442`. Step 3 bổ sung quan sát thông báo, kiểm quyền toàn bộ route, thông báo lỗi/focus của màn hình quản trị P1 và inbox, rồi chạy lại bằng chứng. Không thêm dependency, migration hay thay đổi hợp đồng API. Không đổi `BR/FR/INV`.

## Thay đổi

- **Metric:** `internal/notification/metrics.go`. Publisher và worker mở `/metrics` trên listener nội bộ riêng (`OUTBOX_PUBLISHER_METRICS_ADDR`, `NOTIFICATION_WORKER_METRICS_ADDR`). Đo:
  - số event outbox chưa gửi và tuổi event cũ nhất (giờ database);
  - kết quả publish;
  - kết quả xử lý từng delivery (stored/duplicate/retried/dead_lettered/requeued);
  - độ trễ từ đổi trạng thái đến lần ghi inbox đầu tiên.

  Backlog ready/unacked của queue và DLQ lấy từ plugin `rabbitmq_prometheus` (Compose mở `127.0.0.1:15692`). Không có label ID. Cách xem: [manual-phase-06-notifications.md](manual-phase-06-notifications.md#metric-thông-báo-phase-06-step-3).
- **Quyền:** `test/route_guard_test.go` duyệt toàn bộ route table của router đầy đủ:
  - khách vãng lai nhận 401 trên mọi route cần session;
  - khách hàng nhận 403 trên mọi route `/api/admin/*` và `/api/payment-simulator/*`;
  - mọi mutation dùng cookie mà thiếu CSRF nhận 403;
  - 21 bảng nghiệp vụ không đổi sau các yêu cầu bị từ chối.

  Route mới được thêm sau này tự động được kiểm.
- **Poison message:** `TestNotificationWorkerDeadLettersPoisonMessageWithoutBlockingValidEvents` chạy worker thật. Message hỏng qua 3 lần retry (header `notification_retry_attempt=3`) vào DLQ, không tạo notification. Event hợp lệ phát sau vẫn vào inbox trong lúc message hỏng đang retry.
- **Giao diện:**
  - Lỗi trên màn hình admin P1 được phân theo status và code ổn định: hết phiên, thiếu quyền/CSRF, trùng mã danh mục, trường không hợp lệ (có tên trường), mất mạng, 429.
  - Mở form danh mục hoặc panel chi tiết đơn/đối soát thì focus chuyển vào tiêu đề panel.
  - Nút thao tác trong bảng có nhãn riêng và `data-label` khi hiển thị dạng thẻ trên màn hình nhỏ.
  - Inbox: sau khi đánh dấu đã đọc, focus chuyển sang "Xem đơn" của cùng thẻ; nút được nối với nội dung thông báo bằng `aria-describedby`.

## Kết quả

| Kiểm tra | Môi trường | Kết quả |
|---|---|---|
| `go build ./...`, `go vet ./...`, `gofmt -l .` | local | Đạt |
| `ENV=test go test ./... -count=1` | PostgreSQL 17 local (schema cô lập), RabbitMQ 4.4.1 local | Đạt, 5 package `ok` |
| `ENV=test go test ./... -race -count=1` | như trên, gcc có sẵn | Đạt, trừ một lần fail của test poison khi worker lab chạy song song chiếm một retry. Đã sửa assertion (`254e442`). Test poison và TEST-27 chạy lại với `-race`: PASS |
| `RUN_RABBITMQ_FAULT_TESTS=true … TestNotificationRabbitMQUnavailablePreservesCheckoutAndRecovers` (TEST-27) | dừng/khởi động lại RabbitMQ Compose | PASS (5,4 giây) |
| `bun run typecheck`, `bun run lint`, `bun run test` | frontend | Đạt; 266 test |
| `bun run build` | frontend | Đạt; cảnh báo bundle 614 kB (đã biết) |
| `CI=true E2E_API_PORT=4402 E2E_WEB_PORT=5182 bun run test:e2e` | Chrome headless 390×844, API thật ENV=test, DB test seed lại, publisher + worker chạy | 7/8 đạt, gồm `notifications.spec.ts` (thêm kiểm focus sau đánh dấu đã đọc), catalog/checkout và simulator. `inventory.spec.ts` › cursor pages timeout: không thấy nút "Tải thêm" trên DB test chung; thuộc Phase 02, chưa điều tra |
| `go run ./cmd/verify-invariants` | DB dev (Neon), chỉ đọc | INV-01–11 PASS; INV-12 FAIL ở 3 SKU fixture test `CART-SKU-1/69/73` tạo ngày 25/11 (đã ghi ở Phase 05, cần dọn có duyệt). Không liên quan Phase 06 |

## Truy vết P1

| Yêu cầu | Bằng chứng |
|---|---|
| FR-004 | `TestStoreSettingsArePublicAndOnlyAdminCanUpdate`, route guard |
| FR-005 | `TestAdminCategoryCreationRequiresAuthenticationAndCSRF`, route guard |
| FR-018, TEST-20 | `TestAdminFlashSaleStatistics`, các test stop/quota của flash sale (suite đầy đủ) |
| FR-023, TEST-25 | `order_lifecycle_test.go` (suite đầy đủ, từ Phase 05) |
| FR-036 | `TestAdminReviewDoesNotChangeOrderOrInventory`, route guard |
| FR-041 | `TestAdminOrdersAndReconciliationsRequireAdmin`, route guard |
| FR-003, TEST-24 | `TestEveryRouteEnforcesSessionAdminRoleAndCSRF`, `TestNotificationInboxIsPrivatePaginatedAndReadIsIdempotent` |
| FR-047, TEST-26 | inbox API test, consumer event ID test, `notifications.spec.ts` |
| FR-048, TEST-27 | fault test ở trên, outbox transaction tests |
| FR-049, TEST-28/29 | redelivery test, DLQ routing test, poison test qua worker |
| FR-044/045 | E2E khách hàng ở trên. **Chưa có** hành trình trình duyệt cho màn hình quản trị P1 (cửa hàng, danh mục, đơn, đối soát) |

## Còn mở — chưa đóng checkpoint Step 3

- Hành trình trình duyệt quản trị P1 với API thật chưa có test/bằng chứng.
- `OPEN-02` (đối soát thanh toán muộn) chưa chốt trong PRD; cần hai thành viên duyệt.
- `OPEN-03` chờ đo E0/E1 (Phase 07). Metric độ trễ giao thông báo đã có để đo.
- `TEST-22/23` thuộc Phase 07.
- `inventory.spec.ts` fail và INV-12 trên DB dev, như ở bảng trên.
