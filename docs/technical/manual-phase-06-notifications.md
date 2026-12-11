# Kiểm thử thủ công thông báo Phase 06

Hướng dẫn này chạy API, publisher và consumer trên PostgreSQL/RabbitMQ local. Khi `ENV=test`, các tiến trình chọn `TEST_DATABASE_URL`; không đổi biến hoặc file `.env` của môi trường phát triển.

## Khởi động và migrate

Từ thư mục gốc:

```bash
docker compose up -d postgres rabbitmq
```

Trong terminal backend:

```bash
cd app/backend
ENV=test go run ./cmd/migrate status
ENV=test go run ./cmd/migrate up
```

Migration `00015_create_order_notifications.sql` tạo outbox và inbox. Trong local test database, trạng thái sau khi migrate phải là version 15. Seed dữ liệu UI chỉ vào database được chọn bởi `ENV=test`; lệnh này cập nhật lại các fixture có ID cố định:

```bash
ENV=test ALLOW_SEED=true go run ./cmd/seed
```

Chỉ seed vào test database dùng riêng cho thử nghiệm. Seed từ chối khi đơn fixture còn giữ tồn kho.

## Chạy các tiến trình

Giữ ba terminal backend mở. Khi `ENV=test`, API và workers dùng `TEST_DATABASE_URL`. Publisher/worker cần `RABBITMQ_URL` trong shell hoặc `app/backend/.env`; thay URL mẫu dưới đây nếu Compose đã được cấu hình khác.

```bash
cd app/backend
ENV=test go run ./cmd/api
```

```bash
cd app/backend
ENV=test RABBITMQ_URL=amqp://scalingsale:scalingsale_dev@127.0.0.1:5672/scalingsale go run ./cmd/outbox-publisher
```

```bash
cd app/backend
ENV=test RABBITMQ_URL=amqp://scalingsale:scalingsale_dev@127.0.0.1:5672/scalingsale go run ./cmd/notification-worker
```

Chạy frontend trong terminal khác:

```bash
cd app/frontend
bun run dev
```

Đăng ký hoặc đăng nhập khách hàng, đặt một đơn, mở **Thông báo** từ phần điều hướng khách hàng, rồi kiểm tra thông báo có liên kết **Xem đơn** và nút **Đánh dấu đã đọc**. Mở đơn để xem trạng thái hiện tại; nội dung thông báo chỉ là sự kiện đã xảy ra. Dùng bàn phím để focus nút đánh dấu và nhấn Enter. Trang có thể kiểm tra ở chiều rộng di động 390 px.

## Kiểm tra TEST-26–29

Các PostgreSQL test tạo schema ngẫu nhiên bên trong `TEST_DATABASE_URL`, chạy migration trong schema đó, rồi xóa schema sau khi kết thúc. Không thay `TEST_DATABASE_URL` bằng database phát triển.

Các test RabbitMQ đọc `RABBITMQ_URL` từ environment, hoặc từ `app/backend/.env` khi environment không đặt. Có thể export URL của service local; dùng giá trị mẫu trong `.env.example` và sửa nếu Compose đã cấu hình khác:

```bash
export RABBITMQ_URL='amqp://scalingsale:scalingsale_dev@127.0.0.1:5672/scalingsale'
```

```bash
cd app/backend
ENV=test go test ./test -run 'TestNotificationInboxIsPrivatePaginatedAndReadIsIdempotent|TestNotificationConsumerCommitsOneOwnerRowPerEventID' -count=1
```

Lệnh trên kiểm tra owner/cursor/CSRF/đánh dấu đọc và event ID trùng (`TEST-26`). Redelivery sau khi database commit kiểm tra riêng bằng:

```bash
ENV=test RABBITMQ_URL="$RABBITMQ_URL" go test ./test -run '^TestNotificationConsumerRedeliveryAfterCommitCreatesOneInboxRow$' -count=1
```

`RABBITMQ_URL` phải được export trong terminal và phải trỏ tới broker local đang chạy. Retry hữu hạn và DLQ (`TEST-29`):

```bash
ENV=test RABBITMQ_URL="$RABBITMQ_URL" go test ./test -run '^TestNotificationConsumerRoutesThreeRetriesThenDurableDLQ$' -count=1
```

`TEST-27` chỉ chạy khi `RABBITMQ_URL` là localhost và Docker dùng Unix socket local; nó từ chối Docker endpoint TCP kể cả loopback vì có thể là tunnel. Test dừng service `rabbitmq` trong Compose sau khi checkout đã commit, rồi khởi động lại service khi kết thúc kể cả khi assertion lỗi. Nó xác nhận order vẫn `pending_payment`, outbox chưa publish khi broker dừng, và sau phục hồi có đúng một notification. Chỉ chạy khi bạn chấp nhận gián đoạn RabbitMQ local trong vài giây:

```bash
ENV=test RUN_RABBITMQ_FAULT_TESTS=true RABBITMQ_URL="$RABBITMQ_URL" go test ./test -run '^TestNotificationRabbitMQUnavailablePreservesCheckoutAndRecovers$' -count=1 -v
```

Publisher/worker end-to-end và xác nhận AMQP confirm/routability/persistence:

```bash
ENV=test RABBITMQ_URL="$RABBITMQ_URL" go test ./test -run 'TestNotificationPublisherAndWorkerDeliverOutboxEventEndToEnd|TestNotificationPublisherRequiresConfirmedRoutablePersistentDelivery' -count=1
```

Để kiểm tra giao diện thật ở viewport 390 px, seed test database trước, giữ publisher/worker đang chạy, rồi dùng Chromium đã cài:

```bash
cd app/frontend
CI=true E2E_API_PORT=4400 E2E_WEB_PORT=5180 CHROME_PATH=/usr/bin/google-chrome-stable bun run test:e2e -- notifications.spec.ts
```

Playwright khởi động API/UI riêng trên các port này để tránh tái sử dụng backend đang chạy với cấu hình database khác. Test đặt đơn, đợi thông báo, mở liên kết đơn và đánh dấu đã đọc bằng bàn phím.

## Quan sát và phục hồi broker/DLQ

- RabbitMQ Management UI: `http://localhost:15672`. Dùng thông tin user/password/vhost từ cấu hình Compose local; vhost mặc định là `scalingsale`.
- Các queue chính: `salescale.notifications.order-status.v1`, `salescale.notifications.retry.1s.v2`, `salescale.notifications.retry.5s.v2`, `salescale.notifications.retry.30s.v2` và DLQ `salescale.notifications.dlq.v1`.
- Khi broker gián đoạn, đơn và outbox vẫn được commit trong PostgreSQL. Publisher tự reconnect và retry event chưa publish; worker tự reconnect. Khởi động lại broker mà không xóa volume:

```bash
docker compose start rabbitmq
```

- Trong Management UI, kiểm tra Ready/Unacked ở queue chính và số message tại DLQ. Mở message DLQ chỉ để xem trước; không requeue payload poison trực tiếp vì nó sẽ lặp lại.
- Sau khi xử lý nguyên nhân, nếu cần redrive, publish lại body gốc vào exchange `salescale.order-events.v1` với routing key/event type gốc (`order.pending_payment`, `order.confirmed`, `order.payment_failed`, `order.cancelled` hoặc `order.expired`), giữ `MessageId` bằng `event_id`, `Type` bằng event type và delivery persistent. Xác nhận event đã vào inbox rồi mới ACK/xóa bản DLQ. Consumer khử trùng theo event ID nên redrive an toàn khi gửi lặp.
- Outbox có thể gửi lặp nếu publisher dừng sau publisher confirm nhưng trước khi ghi `published_at`; consumer bảo đảm một notification cho mỗi event ID.

## Metric thông báo (Phase 06 Step 3)

Mỗi tiến trình mở `/metrics` trên listener nội bộ riêng, không qua cổng API. Đặt địa chỉ trong `app/backend/.env` (để trống thì tắt):

| Biến | Tiến trình | Metric chính |
|---|---|---|
| `OUTBOX_PUBLISHER_METRICS_ADDR` (vd. `127.0.0.1:9466`) | `cmd/outbox-publisher` | `salescale_outbox_unpublished_events`, `salescale_outbox_oldest_unpublished_age_seconds` (đọc PostgreSQL mỗi lần scrape, theo giờ database), `salescale_outbox_backlog_scrape_success`, `salescale_outbox_publish_total{result=published\|failed\|lease_lost}` |
| `NOTIFICATION_WORKER_METRICS_ADDR` (vd. `127.0.0.1:9467`) | `cmd/notification-worker` | `salescale_notification_deliveries_total{outcome=stored\|duplicate\|retried\|dead_lettered\|requeued}`, `salescale_notification_delivery_lag_seconds` (từ `occurred_at` của đổi trạng thái đơn tới lần ghi inbox đầu tiên; redelivery không thêm mẫu) |

Backlog queue lấy từ plugin `rabbitmq_prometheus` có sẵn trong image, mở ở `127.0.0.1:15692`:

```bash
curl -s 'http://127.0.0.1:15692/metrics/detailed?vhost=scalingsale&family=queue_coarse_metrics' \
  | grep -E 'rabbitmq_detailed_queue_messages_(ready|unacked)'
```

Label chỉ gồm tên queue/kết quả có tập giá trị cố định; không dùng ID người dùng, đơn hay event. Đọc nhanh khi sự cố: tuổi outbox tăng liên tục là publisher/broker kẹt; `ready` của queue chính tăng là worker chậm hoặc dừng; `dead_lettered` hoặc `ready` của DLQ khác 0 cần tra cứu theo mục trên.

`TEST-27` đặt giới hạn chờ 75 giây làm timeout của bài test. Đây không phải cam kết SLO; `OPEN-03` tiếp tục mở cho đến khi có đo E0/E1.
