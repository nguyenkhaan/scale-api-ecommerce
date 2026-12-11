# Kiểm chứng Phase 02–04 — 11/12/2026

## Phạm vi

Nhánh `dev`, nền commit `38c7111` cùng working tree bổ sung màn hình tồn kho và sửa fixture migration. Yêu cầu: FR-006–029, TEST-01–10/20/21/25 và invariant liên quan. Đợt triển khai mới chỉ bổ sung phần UI tồn kho/ledger còn thiếu của Phase 02 (FR-010–013), kiểm tra lại PostgreSQL integration Phase 03 và checkout Phase 04; không mở rộng sang Phase 05–08.

Các file UI tham chiếu: `docs/ui-design/v2/pages/Inventory.html`, `Inventory-adjust.html`, `Inventory-below-held.html`, `Inventory-history.html`. Dùng admin shell và component Dialog/FormField/LoadMoreButton hiện có; Dialog thêm drawer, giữ focus trap, Escape, khôi phục focus và khóa cuộn nền.

## Hành vi đã bổ sung

- `/admin/inventory` nằm sau admin route guard; service dùng cookie và CSRF hiện có. Backend vẫn kiểm session/role/CSRF cho API quản trị.
- Danh sách hiển thị mã SKU, hiện có, đang giữ và khả dụng; tabs trạng thái, tìm mã SKU và tổng quan được ghi rõ chỉ tính các SKU đã tải. Có tải thêm bằng cursor và làm mới.
- Drawer điều chỉnh nhận số tăng/giảm nguyên khác 0 và lý do tối đa 500 ký tự, xem trước số sau dự kiến, chặn giảm dưới lượng đang giữ và số vượt phạm vi integer an toàn của JavaScript. API server vẫn là nơi kiểm tra cuối cùng và áp dụng delta trong transaction.
- Sau lưu thành công, hiển thị số server trả và invalidate cache catalog/inventory/ledger. Lỗi `INVENTORY_BELOW_RESERVED` yêu cầu xem lại số liệu; lỗi quyền có đường đăng nhập lại. Mất kết nối hoặc lỗi server làm kết quả chưa rõ thì khóa gửi lại, hướng người dùng xem ledger trước khi tạo điều chỉnh mới; không tự retry POST.
- Ledger có thời điểm, mã tài khoản thực hiện, trước/sau, delta và lý do; phân trang mới nhất trước, trạng thái tải/rỗng/lỗi. Không tự dựng email người thực hiện từ UUID.

API giữ nguyên: `GET /api/admin/inventories`, `GET/POST /api/admin/inventories/{skuId}/adjustments`. Không thêm dependency, migration hay thay đổi hợp đồng. API hiện không trả metadata sản phẩm/danh mục hoặc email actor và không có tham số tìm/lọc; UI dùng những trường có thật. Không triển khai bộ lọc tên sản phẩm/danh mục hoặc optimistic version conflict của mockup: request hiện chỉ có `delta` và `reason`, không có `expected_version`.

## Môi trường và cách chạy

- PostgreSQL 17 local qua service `postgres` của Compose, bind `127.0.0.1:5433`.
- Integration test dùng `TEST_DATABASE_URL` local từ môi trường test hiện có; helper tạo schema ngẫu nhiên, migrate và tự dọn cuối suite. Không dùng database development.
- Browser dùng database local riêng được tạo trong lượt kiểm tra, migrate 00001–00015, seed bằng `ENV=test ALLOW_SEED=true go run ./cmd/seed`. `TEST_DATABASE_URL` trỏ tới database này. Không reset hay seed database development/test dùng chung.
- API browser cổng 4402; Vite cổng 5182; Chrome headless, viewport 390×844 và kiểm thêm inventory desktop 1280×900. Có compiler gcc cho race detector.

Từ thư mục gốc:

```bash
docker compose up -d postgres
```

Backend, tại `app/backend` với `TEST_DATABASE_URL` trỏ PostgreSQL local:

```bash
go build ./...
go vet ./...
go test ./... -race -count=1 -timeout 15m
```

Frontend, tại `app/frontend` với `ENV=test` và `TEST_DATABASE_URL` trỏ database browser đã migrate/seed:

```bash
bun run typecheck
bun run lint
bun run test
bun run build
CI=true E2E_API_PORT=4402 E2E_WEB_PORT=5182 bun run test:e2e -- inventory.spec.ts catalog-checkout.spec.ts
```

Sau browser, từ `app/backend`, vẫn chọn database browser bằng `ENV=test`/`TEST_DATABASE_URL`:

```bash
go run ./cmd/verify-invariants
```

## Kết quả

| Cổng | Kết quả |
|---|---|
| Backend build/vet | Đạt |
| Backend full race suite | 245 test cấp cao nhất pass, 0 fail, 5 skip; package `test` hoàn thành trong 55.966 giây |
| PostgreSQL Phase 02–04 | Chạy thật; không có PostgreSQL test bị skip |
| Frontend typecheck/lint/test/build | Đạt; 261 test, 0 fail |
| Playwright API thật | 5/5 pass, 11.2 giây |
| Oracle database browser | INV-01–12 PASS; 0 vi phạm |
| Kiểm tra ảnh và kích thước | Inventory desktop và ledger mobile đã xem ảnh; không overflow ngang; drawer ở đầu viewport |

Năm kịch bản Playwright: catalog active/inactive và lọc danh mục; khách đặt đơn→hủy; admin điều chỉnh→xem ledger và kiểm bàn phím/mobile; mất phản hồi sau commit chỉ ghi một điều chỉnh; tải tiếp trang inventory và ledger (fixture 21 SKU/21 điều chỉnh). Trường hợp giảm dưới reserved kiểm ở form và PostgreSQL `TestInventoryServiceAdjustsAtomicallyAndPaginatesLedger`/controller tests (TEST-21). Full race suite bao gồm sale/cart/preview/concurrency, lost response/replay/conflict/idempotency, kiểm owner và snapshot cart version; oracle cũng được gọi trong các test checkout/lifecycle liên quan.

Đã sửa hai fixture `TestMigrationRepairsMissingPaymentSessionsTable` và `TestMigrationRepairsMissingPaymentEventTables`: chúng cố ý xóa migration 11/12 dưới head 15 nên cần `goose.WithAllowMissing()` khi chạy repair trong test. Trước sửa, Goose từ chối missing migrations khiến bảng payment chưa phục hồi và nhiều test sau đó fail dây chuyền; sau sửa, cả hai regression test và full race suite đạt. Migration runner ứng dụng giữ nguyên chế độ kiểm tra nghiêm ngặt.

## Giới hạn

- Năm test skip đều thuộc notification RabbitMQ Phase 06: redelivery-after-commit, retry/DLQ, publisher→worker end-to-end, broker outage/recovery và confirmed/routable/persistent delivery. Không coi chúng là pass; không đóng checklist notification.
- Production build vẫn cảnh báo JavaScript bundle trên 500 kB. Chưa tối ưu bundle trong phạm vi này.
- Không chạy toàn bộ E2E payment/notification, benchmark E0–E4 hoặc môi trường AKS. Không xác nhận lại tình trạng dữ liệu cũ từng gây oracle FAIL trên database development ở Phase 05.
- Các kết quả hiện tại đóng Phase 02 `9/9`, Phase 03 `10/10`, giữ Phase 04 `9/9`; không đóng checkpoint tổng thể Phase 05, OPEN-02, TEST-22/23 hoặc cổng P1 Phase 06.
- Lúc kiểm tra diff cuối xuất hiện thêm thay đổi metrics notification, các worker và Compose ngoài phần triển khai này. Chúng được giữ nguyên; số liệu backend ở trên là kết quả suite tại thời điểm chạy, không phải nghiệm thu các thay đổi Phase 06 xuất hiện sau đó.
