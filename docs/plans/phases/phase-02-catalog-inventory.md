# Phase 02 — Hàng hóa và tồn kho (An)

**Phụ thuộc:** 01. **Mục tiêu:** `FR-006–013`, `INV-01/02/12`, `TEST-21`. Category admin P1 được để phase 06 nếu chưa cần UI.

**Kiểm tra 11/12/2026 (nhánh `dev`):** `9/9`. Đã bổ sung `/admin/inventory` với form điều chỉnh có lý do và lịch sử ledger theo SKU; dùng API thật, có cursor pagination, trạng thái tải/rỗng/lỗi và hỗ trợ bàn phím/mobile. Backend build/vet/race đạt; frontend 261 test, typecheck/lint/build đạt; browser acceptance Phase 02–04 đạt 5/5. [Bằng chứng và giới hạn kiểm tra](../../technical/verification-phase-02-04.md).

## Step 1 — Catalog

- [x] BE: migration categories/products/SKUs; admin tạo/sửa/ẩn, kiểm SKU duy nhất, không hard-delete lịch sử.
- [x] FE: danh sách/chi tiết sản phẩm có SKU, tìm/lọc/phân trang; form quản trị sản phẩm/SKU tối giản.
  - `/products` có tìm kiếm, lọc danh mục và cursor “Tải thêm”; `/products/:productId` có chi tiết, SKU, giá và thêm giỏ. `/admin/products` và `/admin/products/:productId` hỗ trợ tạo/sửa sản phẩm, tạo SKU với tồn ban đầu và sửa giá/trạng thái SKU.
- [x] Kiểm: API contract và browser với sản phẩm active/inactive, dữ liệu phân trang.
  - API: `test/catalog_api_test.go` kiểm active/inactive, search, pagination và CSRF admin. Browser: `app/frontend/e2e/catalog-checkout.spec.ts` kiểm sản phẩm active, lọc danh mục, chi tiết và ẩn sản phẩm inactive; Playwright chạy Chrome ở viewport 390×844.

## Step 2 — Tồn kho

- [x] BE: migration inventory/adjustment ledger; nhập và điều chỉnh trong transaction, không giảm dưới reserved.
- [x] FE: form điều chỉnh có lý do; hiển thị on_hand, reserved, available cho admin.
  - `/admin/inventory` có menu quản trị, danh sách và ledger phân trang; lọc mã SKU/trạng thái trên dữ liệu đã tải. Drawer hiển thị số trước/sau dự kiến, bắt buộc số nguyên khác 0/lý do, chặn giảm dưới reserved, gửi CSRF và làm mới cache sau lưu. Nếu mất phản hồi, chặn gửi lại và yêu cầu kiểm lịch sử. API: `GET /admin/inventories`, `GET/POST /admin/inventories/:skuId/adjustments`.
- [x] Kiểm: `TEST-21`, kiểm constraint INV-01 và ledger INV-12 trên PostgreSQL thật.
  - Bằng chứng: `TestInventoryServiceAdjustsAtomicallyAndPaginatesLedger` (giảm dưới reserved → `ErrBelowReserved`), `TestInventoryMigrationEnforcesCountersAndLedger`, `inventory_controller_test.go` (`409 INVENTORY_BELOW_RESERVED`). Test PostgreSQL cần `TEST_DATABASE_URL`.

## Step 3 — Tích hợp

- [x] BE: seed có nhiều sản phẩm và biến thể, API đọc không lộ số liệu nội bộ sai quyền.
- [x] FE: nối form/list với API thật, trạng thái lỗi/rỗng và cập nhật sau sửa.
  - Catalog và form Product/SKU dùng API thật, có loading/error/empty/not-found state; query được làm mới sau khi lưu sản phẩm hoặc SKU.
- [x] Checkpoint: admin tạo SKU + tồn; khách xem đúng hàng; build/test/contract đạt.
  - Kiểm tra lại 11/12/2026: form tạo SKU/tồn, điều chỉnh, ledger, phân trang, mất phản hồi sau commit, bàn phím/mobile và catalog public active/inactive đạt qua Playwright với API thật. Frontend 261 test/typecheck/lint/build đạt. Backend `go test ./... -race -count=1 -timeout 15m`: 245 test cấp cao nhất pass, 5 RabbitMQ test ngoài phạm vi bị skip; toàn bộ PostgreSQL integration đã chạy. Oracle trên DB browser: INV-01–12 đạt, không có vi phạm. Chi tiết ở tài liệu bằng chứng liên kết đầu phase.
