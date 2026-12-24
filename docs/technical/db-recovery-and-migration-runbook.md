# Runbook phục hồi ledger INV-12 (R02) và nâng cấp migration 15 (R03)

**Ngày lập:** 24/12/2026.  
**Phạm vi:** Hướng dẫn kiểm tra chỉ đọc, diễn tập trên bản sao/DB lab và quy trình áp dụng có kiểm soát cho môi trường mục tiêu. **Không chạy trực tiếp thao tác ghi/migration lên DB production khi chưa có bản sao lưu và kiểm chứng trên bản sao.**

---

## 1. Nguyên nhân gốc của R02 (3 SKU vi phạm INV-12)

1. Trong quá trình rà soát chỉ đọc trên DB được chỉ định, `INV-01`–`INV-11` đạt, riêng `INV-12` báo 3 SKU:
   - `CART-SKU-1`: `on_hand = 5`, `SUM(delta) = 0`, `finalized = 0`
   - `CART-SKU-69`: `on_hand = 8`, `SUM(delta) = 0`, `finalized = 2`
   - `CART-SKU-73`: `on_hand = 8`, `SUM(delta) = 0`, `finalized = 2`
2. **Truy nguyên mã nguồn:** Hàm helper `cartSeedSKU` trong `app/backend/test/cart_support_test.go` trước bản vá chỉ chèn vào bảng `inventories` mà không ghi bản ghi `INITIAL_STOCK` tương ứng vào `inventory_adjustments`. Trong lần chạy test ngày 25/11/2026 (đã ghi nhận ở `docs/plans/phases/phase-05-payment-lifecycle.md`), bộ test từng ghi vào schema `public` chung nên để lại các SKU fixture `CART-SKU-*` thiếu dòng ledger ban đầu.
3. **Ngăn tái diễn:** `cartSeedSKU` đã được sửa để luôn ghi dòng `INITIAL_STOCK` vào `inventory_adjustments` mỗi khi `on_hand > 0`, và `lifecycleRequireInvariants` hiện kiểm đủ cả `INV-12`.

---

## 2. Quy trình kiểm tra & phục hồi R02 (thực hiện trên bản sao trước)

### Bước 2.1 — Sao lưu và dựng bản sao
Tạo snapshot/backup của DB mục tiêu (`pg_dump` hoặc branch/clone trên PostgreSQL/Neon) trước mọi thao tác. Thực hiện toàn bộ Bước 2.2–2.4 trên **bản sao** trước.

### Bước 2.2 — Truy vấn đối chiếu bằng chứng (chỉ đọc)
Chạy trong transaction `READ ONLY` để kiểm tra đầy đủ các SKU bị ảnh hưởng và đơn hàng tham chiếu:

```sql
BEGIN TRANSACTION READ ONLY;

SELECT s.id AS sku_id, s.code, i.on_hand, i.reserved,
       COALESCE(a.delta_sum, 0) AS ledger_sum,
       COALESCE(f.sold_qty, 0) AS finalized_qty,
       (i.on_hand + COALESCE(f.sold_qty, 0) - COALESCE(a.delta_sum, 0)) AS missing_initial_delta
FROM skus s
JOIN inventories i ON i.sku_id = s.id
LEFT JOIN (SELECT sku_id, SUM(delta) AS delta_sum FROM inventory_adjustments GROUP BY sku_id) a ON a.sku_id = s.id
LEFT JOIN (SELECT sku_id, SUM(quantity) AS sold_qty FROM inventory_reservations WHERE status = 'finalized' GROUP BY sku_id) f ON f.sku_id = s.id
WHERE i.on_hand <> COALESCE(a.delta_sum, 0) - COALESCE(f.sold_qty, 0)
ORDER BY s.code;

SELECT s.code, o.id AS order_id, o.status, o.created_at, oi.quantity, r.status AS res_status
FROM skus s
LEFT JOIN order_items oi ON oi.sku_id = s.id
LEFT JOIN orders o ON o.id = oi.order_id
LEFT JOIN inventory_reservations r ON r.order_item_id = oi.id
WHERE s.code IN ('CART-SKU-1', 'CART-SKU-69', 'CART-SKU-73')
ORDER BY s.code, o.created_at;

ROLLBACK;
```

### Bước 2.3 — Bù dòng ledger khởi tạo có truy vết (không sửa tay `inventories.on_hand` và không xóa đơn lịch sử)
Vì `CART-SKU-69` và `CART-SKU-73` đã có đơn `confirmed` (`finalized = 2`, `ON DELETE RESTRICT` theo BR-04), **không xóa SKU hoặc đơn liên quan**. Khi bằng chứng Bước 2.2 xác nhận cả 3 SKU đều là fixture test `CART-SKU-*` có `ledger_sum = 0` và chưa có dòng `INITIAL_STOCK`:

```sql
BEGIN;

-- Thay <ADMIN_USER_ID> bằng UUID tài khoản quản trị thực hiện đối soát.
INSERT INTO inventory_adjustments (sku_id, actor_user_id, delta, on_hand_before, on_hand_after, reason)
SELECT s.id,
       '<ADMIN_USER_ID>'::uuid,
       i.on_hand + COALESCE(f.sold_qty, 0) AS initial_stock,
       0,
       i.on_hand + COALESCE(f.sold_qty, 0),
       'INITIAL_STOCK_BACKFILL_R02_CART_SKU_FIXTURE'
FROM skus s
JOIN inventories i ON i.sku_id = s.id
LEFT JOIN (SELECT sku_id, COUNT(*) AS cnt FROM inventory_adjustments GROUP BY sku_id) a ON a.sku_id = s.id
LEFT JOIN (SELECT sku_id, SUM(quantity) AS sold_qty FROM inventory_reservations WHERE status = 'finalized' GROUP BY sku_id) f ON f.sku_id = s.id
WHERE s.code IN ('CART-SKU-1', 'CART-SKU-69', 'CART-SKU-73')
  AND COALESCE(a.cnt, 0) = 0
  AND i.on_hand + COALESCE(f.sold_qty, 0) > 0;

-- Nếu không muốn các SKU fixture này xuất hiện trên giao diện demo, chỉ ngừng bán (BR-04):
UPDATE skus SET status = 'inactive', updated_at = now()
WHERE code IN ('CART-SKU-1', 'CART-SKU-69', 'CART-SKU-73');

COMMIT;
```

### Bước 2.4 — Xác minh sau phục hồi
Chạy oracle trên bản sao:

```bash
cd app/backend
DATABASE_URL="<CLONE_DATABASE_URL>" go run ./cmd/verify-invariants
```

Điều kiện đạt: `0 invariant(s) violated` (đủ cả `INV-01` đến `INV-12`).

---

## 3. Quy trình kiểm thử và áp dụng migration 15 (R03)

### Bước 3.1 — Kiểm tra phiên bản schema hiện tại (chỉ đọc)
```sql
SELECT max(version_id) AS current_version FROM goose_db_version WHERE is_applied;
SELECT to_regclass('public.outbox_events') AS outbox_events,
       to_regclass('public.notifications') AS notifications;
```

### Bước 3.2 — Diễn tập trên bản sao / DB lab
1. Chạy nâng cấp schema lên migration 15 (tạo `outbox_events` và `notifications`):
   ```bash
   cd app/backend
   DATABASE_URL="<CLONE_DATABASE_URL>" go run ./cmd/migrate up
   ```
2. Kiểm tra phiên bản mới là `15`, cả 2 bảng tồn tại và chạy `go run ./cmd/verify-invariants` đạt `0 invariant(s) violated`.
3. Kiểm tra quy trình rollback trên bản sao nếu cần:
   ```bash
   DATABASE_URL="<CLONE_DATABASE_URL>" go run ./cmd/migrate down
   DATABASE_URL="<CLONE_DATABASE_URL>" go run ./cmd/migrate up
   ```
4. Khởi động bản API `HEAD` cùng `outbox-publisher`, `notification-worker` và RabbitMQ trỏ vào bản sao; xác nhận tạo đơn thành công → có bản ghi trong `outbox_events` → publisher đánh dấu `published_at` → khách thấy thông báo trong `notifications`.

### Bước 3.3 — Thứ tự triển khai lên môi trường mục tiêu (Giai đoạn 2)
1. Tạo snapshot/backup DB mục tiêu.
2. Áp dụng migration 15 **trước** khi triển khai phiên bản API `HEAD` (migration 15 chỉ thêm bảng mới, không phá vỡ phiên bản API đang chạy ở schema 14).
3. Triển khai API `HEAD` (có kiểm tra tương thích schema ở readiness — `R21`), sau đó khởi động `outbox-publisher` và `notification-worker`.
4. Chạy `verify-invariants` và kiểm tra luồng đặt đơn + inbox trên môi trường nghiệm thu.
