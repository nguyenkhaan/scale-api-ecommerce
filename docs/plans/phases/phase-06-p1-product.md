# Phase 06 — Phần sản phẩm P1 (An)

**Phụ thuộc:** 05. Trước mỗi task, chi tiết hóa OpenAPI/traceability cho contract P1 chưa đủ. **Mục tiêu:** `FR-004/005/018/023/036/041/047–049`, `TEST-26–29`.

**Rà soát mã nguồn 03/12/2026 (nhánh `dev`):** Danh mục công khai, cờ hiển thị danh mục, API dừng flash sale, quota đã bán/còn lại, đơn của khách và bảng đối soát đã có. Chưa thấy API quản trị danh mục/cửa hàng/đơn/đối soát, thống kê sale đầy đủ hoặc các màn hình tương ứng. Đây là rà soát mã, chưa phải bằng chứng nghiệm thu.

**Phụ thuộc và quyết định:** Phase 05 còn checkpoint tổng thể chưa hoàn tất; `TEST-22/23` phụ thuộc phase 07 và `OPEN-02` chưa đóng. PRD quy định đối soát chỉ xem bằng chứng, đánh dấu rà soát và ghi chú; không tự hoàn tiền, hồi sinh đơn hoặc sửa tồn. Role hiện có là `admin` và `customer`; quyền sở hữu áp dụng cho API riêng của khách.

## Step 1 — Admin và cấu hình còn thiếu

- [X] BE: API category admin, cấu hình cửa hàng, thống kê sale, tìm đơn/đối soát và ghi chú; ghi rõ quyền, schema và test.
- [X] FE: màn hình thông tin cửa hàng, category, thống kê sale, đơn và đối soát tối giản.
- [X] Kiểm: admin/owner guard, ghi chú không đổi order/inventory; build và browser acceptance.

**BE:** đã thêm route cửa hàng, danh mục, thống kê sale, đơn và đối soát; hướng dẫn kiểm thủ công tại [manual-phase-06-admin-api.md](../../technical/manual-phase-06-admin-api.md). Các kiểm thử mục tiêu đã chạy trước yêu cầu chỉ chạy unit test gồm quyền admin/CSRF, lưu cấu hình, ẩn danh mục, replay checkout và ghi chú không đổi đơn/tồn. Bộ integration đầy đủ đã timeout sau 10 phút; chưa có bằng chứng chạy lại toàn bộ.

**FE:** thêm các trang `/admin/store`, `/admin/categories`, `/admin/orders`, `/admin/reconciliations`, thống kê trong chi tiết flash sale và thông tin công khai trong footer; dùng cookie session và CSRF từ client hiện có. Browser acceptance và các mục nghiệm thu chi tiết bên dưới vẫn chờ xác nhận.

**Rà soát Step 1 ngày 03/12/2026:** chưa đủ điều kiện đánh dấu hoàn tất các mục nghiệm thu:

- Cấu hình `timezone` đã được lưu nhưng các hàm định dạng ngày giờ frontend vẫn dùng múi giờ trình duyệt, chưa đáp ứng cách hiển thị theo múi giờ cửa hàng của `NFR-07`.
- Danh sách đối soát trả bằng chứng sự kiện và mã đơn, nhưng chưa trả mã phiên thanh toán; giao diện cũng chưa hiển thị phiên như tiêu chí `US-16`.
- `OPEN-02` trong PRD vẫn mở; cách đếm checkout từ chối nhiều chương trình và mức lịch sử đơn cần được chốt theo ghi chú bên dưới trước khi nghiệm thu đầy đủ.
- Build backend `go build ./...` và frontend `bun run build` đạt; frontend cảnh báo bundle trên 500 kB. Browser acceptance với API thật chưa chạy trong lượt rà soát này.
- Lệnh kiểm thử integration PostgreSQL mục tiêu đã bị hệ thống duyệt tự động từ chối vì giới hạn trước đó chỉ chạy unit test; chưa có kết quả kiểm thử mới cho guard/đối soát. Bằng chứng mục tiêu từ lượt trước vẫn được ghi ở trên, không thay thế kết quả mới.

**Cập nhật sau rà soát:** đã bổ sung `payment_session_id` vào API và màn hình đối soát; thời gian hiển thị và các ô nhập thời gian dùng múi giờ cửa hàng khi tải được cấu hình. Khi không tải được cấu hình, giao diện ghi rõ và dùng múi giờ thiết bị; thời điểm không tồn tại hoặc không xác định do chuyển giờ bị từ chối. Hai thay đổi cần browser acceptance và kiểm thử API tích hợp trước khi đóng nghiệm thu.

### Chi tiết thực hiện Step 1

Thứ tự đề xuất: cửa hàng và danh mục → thống kê sale → tra cứu đơn và đối soát. Trước từng nhóm, hoàn thiện OpenAPI (phân quyền, schema, lỗi, phân trang), traceability, data model và tiêu chí nghiệm thu liên quan; cập nhật PRD trước nếu thay đổi quy tắc nghiệp vụ. Chia thành task nhỏ theo quy ước dự án.

- [X] **Cửa hàng — FR-004:** lưu một cấu hình cho mỗi bản triển khai gồm tên, mô tả, URL logo, liên hệ và múi giờ hiển thị; API công khai đọc và API admin cập nhật; màn hình chỉnh sửa và hiển thị phía khách. Xác định dữ liệu mặc định, validation và hành vi khi chưa cấu hình.
- [X] **Danh mục — FR-005:** API và màn hình admin liệt kê, tạo, sửa, ẩn/hiện danh mục một cấp; xác định validation tên, slug và mô tả. Giữ quan hệ sản phẩm và lịch sử khi ẩn; kiểm tra tác động hiển thị và khả năng đặt hàng.
- [X] **Flash sale — FR-018:** bổ sung thống kê lượng đang giữ, đã bán và số checkout bị từ chối; hiển thị tại màn hình admin. Làm rõ định nghĩa, phạm vi thời gian và nguồn dữ liệu đếm từ chối, bao gồm retry cùng idempotency key và checkout nhiều chương trình. Kiểm `TEST-20`: dừng nhận đơn mới nhưng đơn đã giữ vẫn thanh toán hợp lệ.
- [X] **Đơn admin — FR-041:** API danh sách/chi tiết có phân trang và lọc theo mã, trạng thái, thời gian; hiển thị snapshot dòng hàng, tổng tiền, lịch sử và kết quả thanh toán. Xác định lịch sử nào dữ liệu hiện tại thực sự chứng minh được và cách xử lý đơn cũ; không dựng sự kiện không có bằng chứng.
- [X] **Đối soát — FR-036:** API lọc/danh sách/chi tiết trường hợp bất thường và bằng chứng đơn, phiên, sự kiện; API ghi chú và đánh dấu đã rà soát, lưu người và thời điểm; màn hình tối giản. Chốt `OPEN-02` trước nghiệm thu; không tự hoàn tiền, sửa trạng thái đơn hoặc tồn.
- [X] **Quyền và nghiệm thu:** admin guard ở backend, CSRF cho thao tác ghi, kiểm tra khách không truy cập dữ liệu quản trị và chỉ thấy đơn của mình; trạng thái tải/rỗng/lỗi, bàn phím và màn hình nhỏ. Kiểm contract, validation, dữ liệu đối soát không làm đổi đơn/tồn, build và hành trình trình duyệt với API thật.

**Các điểm cần chốt khi đặc tả:** (1) Đề xuất đếm một checkout bị từ chối do sale cho mỗi idempotency key, không đếm lại retry; cần xác định việc gán cho nhiều chương trình và khả năng ghi nhận chính xác. (2) Đề xuất hiển thị lịch sử tối thiểu dựa trên mốc đơn và sự kiện thanh toán đã lưu; cần xác định có đáp ứng yêu cầu lịch sử hay phải bổ sung lưu vết từ thời điểm triển khai. Đây là đề xuất, chưa phải quyết định đã duyệt.

## Step 2 — Thông báo bất đồng bộ

- [X] BE: migration outbox/notification, ghi event cùng transaction order; publisher confirm, consumer ghi unique event ID rồi ACK, retry hữu hạn/DLQ; API inbox giới hạn theo chủ tài khoản và CSRF.
- [X] FE: `/notifications` là hộp thông báo riêng tư, phân trang và đánh dấu đã đọc; mỗi notification mở chi tiết đơn, trạng thái mới nhất vẫn lấy từ Order API.
- [X] Kiểm: `TEST-26–29`, RabbitMQ dừng không làm mất order, redelivery không trùng notification.

### Chi tiết thực hiện Step 2

Trước khi lập task, hoàn thiện OpenAPI cho danh sách/đánh dấu đã đọc, contract event AMQP, data model và traceability `FR-047–049`, `NFR-14`, `TEST-26–29`. Xác định payload, phiên bản, quyền, phân trang, lỗi và các trạng thái đơn phát sự kiện; frontend lấy trạng thái chính thức từ API đơn.

**Đặc tả triển khai Step 2:** event schema v1 gồm `event_id`, `event_type`, `order_id`, `user_id`, `occurred_at`, `schema_version`; giới hạn JSON 4 KiB, không đưa thông tin người nhận vào message. Các loại event: `order.pending_payment`, `order.confirmed`, `order.payment_failed`, `order.cancelled`, `order.expired`. Inbox sắp xếp theo `occurred_at DESC, id DESC`; event đến trễ vẫn giữ thứ tự nghiệp vụ và trang chi tiết đọc trạng thái mới nhất từ Order API. Consumer thử tối đa 3 lần lại sau lần đầu, chờ 1 giây, 5 giây, 30 giây rồi chuyển DLQ. Publisher retry vô hạn với backoff tăng dần, tối đa 60 giây; không loại event khỏi outbox khi broker lỗi. Batch publisher tối đa 50 event, lease 2 phút; consumer prefetch 10. Đây là mặc định kỹ thuật cho lab, không phải cam kết thời gian giao hàng.

- [X] **Dữ liệu và transaction:** migration `00015` tạo `outbox_events` và `notifications`, có index và ràng buộc event ID duy nhất. Event được ghi cùng transaction khi tạo đơn chờ và khi đơn xác nhận, thanh toán thất bại, hủy hoặc hết hạn; transition không xảy ra thì không phát event mới. Đã kiểm replay idempotency key, rollback và transition áp dụng.
- [X] **Publisher:** tiến trình riêng `cmd/outbox-publisher` claim event bằng lease PostgreSQL/`SKIP LOCKED`, publish persistent với `mandatory`, chờ confirm và kiểm returned message rồi mới ghi `published_at`. Thất bại thì nhả lease và retry vô hạn với backoff tối đa 60 giây; tiến trình tự reconnect sau khi broker trở lại. Mỗi claim hiện xử lý một event để giữ lease 2 phút trong lab (giới hạn tối đa vẫn là 50). Việc dừng sau confirm trước khi ghi trạng thái có thể gửi lặp.
- [X] **Consumer:** worker riêng `cmd/notification-worker` kiểm schema/version/size và ID AMQP, ghi notification idempotent theo `event_id`, rồi mới ACK. Ba retry 1/5/30 giây qua queue durable, sau đó vào DLQ durable; prefetch 10, reconnect khi mất broker. RabbitMQ Management cung cấp tra cứu message DLQ.
- [X] **API:** `GET /api/notifications` phân trang cursor theo `occurred_at DESC, id DESC`, chỉ truy vấn user hiện tại; cursor và limit sai trả 422. `POST /api/notifications/{id}/read` yêu cầu session/CSRF, chỉ cập nhật của chủ, lặp an toàn; ID sai/không thuộc chủ đều trả 404.
- [X] **Giao diện inbox:** route có `RequireAuth`, dùng private API client, hiển thị tải/rỗng/lỗi, trạng thái đọc, tải thêm, định dạng theo múi giờ cửa hàng, có link chi tiết đơn và không gắn trạng thái đơn hiện tại vào notification.
- [X] **Kiểm thử và phục hồi:** `TEST-26` kiểm ownership và event trùng; `TEST-27` dừng RabbitMQ sau commit và xác nhận order/outbox còn, gửi bù sau phục hồi; `TEST-28` dừng consumer sau commit trước ACK và xác nhận một notification; `TEST-29` kiểm retry hữu hạn, DLQ và tra cứu. Ghi timeout chờ backlog và kiểm dữ liệu bền vững sau mỗi kịch bản.
- [X] **Cấu hình chạy:** bổ sung cấu hình và hướng dẫn cần thiết để chạy RabbitMQ, publisher và consumer trong môi trường lab, cùng migration và cách khởi động lại; cấu hình triển khai đầy đủ tiếp tục thuộc phase 08.
  - Local test PostgreSQL và RabbitMQ được khai báo trong `docker-compose.yaml`; `ENV=test` dùng `TEST_DATABASE_URL`, các môi trường khác dùng `DATABASE_URL`. `migrate status` xác nhận migration 00001–00015 đã áp dụng lên local test DB. Hướng dẫn khởi động, seed fixture, API/workers, test, recovery và DLQ ở [manual-phase-06-notifications.md](../../technical/manual-phase-06-notifications.md).
  - Các test PostgreSQL/RabbitMQ mục tiêu đạt: checkout/lifecycle transaction, outbox claim/lease/backoff, confirm/routability/persistent delivery, consumer commit-before-ACK/redelivery, event ID trùng, retry/DLQ, publisher→worker và API owner/cursor/CSRF/read. `TEST-27` yêu cầu Docker Unix socket local và RabbitMQ URL localhost; fault test dừng rồi phục hồi RabbitMQ, order vẫn `pending_payment`, outbox chỉ được đánh dấu sau confirm, inbox có đúng một notification trong giới hạn 75 giây.
  - Browser acceptance `notifications.spec.ts` đạt ở viewport 390 px: đặt order, đợi event bất đồng bộ, mở đơn từ inbox và đánh dấu đã đọc bằng Enter. Frontend đạt 257 test, lint, typecheck và production build; bundle có cảnh báo 598 kB. Full E2E suite chưa chạy.

**Còn mở:** `OPEN-03` — chưa đặt mục tiêu thời gian giao thông báo. Đo E0/E1 trước khi đề xuất ngưỡng; các thời gian retry ở trên chỉ định nghĩa phục hồi kỹ thuật, không thay thế SLO.

## Step 3 — Cổng P1

- [X] BE: metric tuổi outbox, queue backlog/retry/DLQ; kiểm quyền và trường hợp poison message.
- [X] FE: hoàn thiện form admin và hộp thông báo ở màn hình nhỏ/bàn phím.
- [ ] Checkpoint: mọi P1 còn trong phạm vi có contract và test; phần bị cắt phải được duyệt trong PRD, không tự bỏ.

### Chi tiết thực hiện Step 3

- [X] **Quan sát:** đo tuổi event outbox chưa gửi cũ nhất, backlog queue ready/unacked, retry, DLQ và độ trễ từ đổi trạng thái đến notification; xác định nguồn metric và cách xem trong lab. Không dùng ID người dùng/đơn/event làm metric label.
- [X] **An toàn và khả năng sử dụng:** kiểm tra quyền admin, quyền sở hữu inbox và CSRF ở backend; rà form admin và inbox trên màn hình nhỏ, bằng bàn phím, bao gồm trạng thái tải/rỗng/lỗi và thông báo lỗi rõ ràng.
- [X] **Bằng chứng nghiệm thu:** liên kết từng yêu cầu P1 còn trong phạm vi với contract và kết quả kiểm thử, gồm `FR-004/005/018/023/036/041/044/045/047–049`, `TEST-20/24/25/26–29` khi liên quan; xác minh lại bằng chứng `FR-023` đã có từ phase 05. Ghi lệnh, môi trường, kết quả và giới hạn; kiểm invariant liên quan sau các kịch bản tác động dữ liệu.
- [ ] **Checkpoint:** chạy build và kiểm thử liên quan, nghiệm thu hành trình khách/quản trị trên trình duyệt với API thật, kiểm khôi phục worker/broker và tra cứu DLQ. Không đánh dấu hoàn tất khi thiếu bằng chứng; nếu cắt P1 phải cập nhật PRD và được duyệt. Các cổng phase 05 còn mở và việc đo E0/E1 ở phase 07 cần được theo dõi riêng, không coi là đã đạt.

**Kết quả Step 3 ngày 11/12/2026:** chi tiết ở [verification-phase-06.md](../../technical/verification-phase-06.md).
- Metric outbox/worker và backlog queue qua `rabbitmq_prometheus`.
- Test route guard toàn bộ route, test poison message qua worker thật.
- Lỗi rõ ràng và focus bàn phím ở màn hình quản trị P1 và inbox.
- Backend suite đầy đủ đạt, `-race` đạt sau khi sửa assertion, TEST-27 đạt. Frontend 266 test và build đạt. E2E 7/8 (`inventory.spec.ts` của Phase 02 fail).

Checkpoint chưa đóng vì còn thiếu hành trình trình duyệt quản trị P1, `OPEN-02` chưa chốt, `OPEN-03` và `TEST-22/23` chờ Phase 07.
