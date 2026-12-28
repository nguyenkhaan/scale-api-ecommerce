# Hướng dẫn dựng bản demo đầy đủ bằng Docker Compose (R09)

Tài liệu này mô tả cách dựng sạch toàn bộ hệ thống **SaleScale** gồm: PostgreSQL, Redis, RabbitMQ, API Go/Gin (1 hoặc 2 instance), `expiry-worker`, `outbox-publisher`, `notification-worker`, Frontend React/Vite và cổng NGINX (`demo-gateway`).

- Cổng công khai duy nhất cho trình duyệt là `http://127.0.0.1:8080`.
- Các endpoint `/metrics` (cổng `9464`/`9465`/`9466`), PostgreSQL, Redis và RabbitMQ chỉ mở nội bộ trong mạng Compose (hoặc loopback local) và bị chặn tại `demo-gateway`.

---

## 1. Dựng sạch với 1 API instance

```bash
# 1. Build image backend (đủ 9 binary) và frontend
docker compose --profile demo build

# 2. Khởi động hạ tầng dữ liệu
docker compose --profile demo up -d --wait bench-postgres redis bench-rabbitmq

# 3. Chạy migration, kiểm tra tương thích schema và seed dữ liệu demo
docker compose --profile demo run --rm --no-deps --entrypoint migrate api1 up
docker compose --profile demo run --rm --no-deps --entrypoint schema-check api1
docker compose --profile demo run --rm --no-deps -e ALLOW_SEED=true --entrypoint seed api1

# 4. Khởi động lưu trữ ảnh (gateway cần upstream minio), rồi API, 3 worker nền, frontend, gateway và Prometheus
docker compose --profile demo up -d --wait minio
docker compose --profile demo up minio-init minio-policy
docker compose --profile demo up -d api1 bench-worker outbox-publisher notification-worker frontend demo-gateway prometheus
```

## 2. Chạy với 2 API instance sau gateway

```bash
API_INSTANCES=2 DB_MAX_OPEN_CONNS=5 \
  docker compose --profile demo --profile demo-scale up -d --force-recreate \
  api1 api2 bench-worker outbox-publisher notification-worker frontend demo-gateway
```

## 3. Kiểm tra luồng đầu-cuối (đặt đơn → outbox → RabbitMQ → inbox)

1. Mở `http://127.0.0.1:8080`, kiểm tra readiness:
   ```bash
   curl -fsS http://127.0.0.1:8080/api/health/ready
   # Kỳ vọng: {"status":"service up"}
   ```
2. Xác nhận `/metrics` không lộ qua gateway:
   ```bash
   curl -i http://127.0.0.1:8080/metrics
   # Kỳ vọng: HTTP/1.1 404 Not Found
   ```
3. Đăng nhập tài khoản khách demo, thêm sản phẩm vào giỏ, xem trước và đặt đơn.
4. Mở trang **Thông báo** (`/notifications`): thấy thông báo trạng thái đơn mới tạo (`order.pending_payment`).
5. **Kiểm tra chịu lỗi RabbitMQ:**
   ```bash
   docker compose --profile demo stop bench-rabbitmq
   ```
   - Đặt thêm một đơn mới: checkout vẫn thành công (`201 Created`), sự kiện được giữ trong bảng `outbox_events`.
   - Khởi động lại RabbitMQ:
     ```bash
     docker compose --profile demo start bench-rabbitmq
     ```
   - Sau vài giây, `outbox-publisher` gửi bù sự kiện và `notification-worker` ghi thông báo vào hộp thư của khách (không mất, không trùng).
6. **Kiểm chứng bất biến sau demo:**
   ```bash
   docker compose --profile demo run --rm --no-deps --entrypoint verify-invariants api1
   ```

## 4. Dọn dẹp môi trường

```bash
docker compose --profile demo --profile demo-scale down
# Thêm -v nếu muốn xóa sạch volume dữ liệu lab/demo
```
