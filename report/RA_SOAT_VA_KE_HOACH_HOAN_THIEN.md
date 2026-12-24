# ScalingAPI — Rà soát hiện trạng và kế hoạch hoàn thiện báo cáo

Ngày rà soát: **24/12/2026**. Mã nguồn đối chiếu: **`22c02b3d5fcc796c5dad0f9dca48bd4804afe13b`**.

Tài liệu này giúp nhóm quyết định việc cần làm trước khi viết bản báo cáo cuối. Đây là kết quả đọc tài liệu và đối chiếu những luồng mã chính, không phải biên bản nghiệm thu toàn hệ thống. Các số đo tháng 12 được dẫn lại từ tài liệu trong kho mã; chưa được đo lại trong phiên rà soát này.

Một số thuật ngữ dùng trong kế hoạch: **oracle** là truy vấn đối chiếu các bất biến dữ liệu; **pool** là nhóm kết nối DB mà một tiến trình được sử dụng; **run** là một lần đo; **smoke test** là lần chạy ngắn để kiểm quy trình; **VU** là người dùng ảo của k6. p95/p99 là ngưỡng độ trễ mà 95%/99% mẫu không vượt quá.

## 1. Đánh giá chung

Dự án đã có phần hiện thực đủ đáng kể để xây dựng một báo cáo thuyết phục: checkout nhiều SKU trong một giao dịch, chống tạo đơn trùng, xử lý vòng đời giữ hàng, thông báo qua outbox, cache công khai và giới hạn tải. Vấn đề trước mắt là hoàn thiện bằng chứng và quy trình tái lập, thay vì bổ sung thêm nghiệp vụ bán hàng.

Ba giai đoạn đề xuất của nhóm là phù hợp. Nên điều chỉnh cách thực hiện như sau:

1. **Rà soát và hoàn thiện phần còn thiếu:** sửa công cụ đo, hoàn chỉnh môi trường chạy, xử lý các lỗi còn mở và chỉ tối ưu thêm khi có số liệu chỉ ra điểm nghẽn.
2. **Triển khai và đo lại trên phiên bản đã chốt:** tách lab Compose với bản triển khai AKS; thu cả hiệu năng lẫn kết quả kiểm chứng dữ liệu.
3. **Hoàn thiện báo cáo theo bằng chứng:** có thể viết trước chương 1–4; chỉ chốt chương 5–6 và tóm tắt sau khi có số đo cuối.

Điểm cần giữ xuyên suốt: **tối ưu API có giá trị khi hệ thống vẫn tạo đúng đơn và giữ đúng hàng**. Kết quả “thêm API nhưng không nhanh hơn” hoặc “giới hạn tải làm nhận ít đơn hơn” vẫn có giá trị học thuật nếu phép đo rõ ràng và giải thích được nguyên nhân.

## 2. Hiểu đúng yêu cầu đề tài

### 2.1. Hai câu hỏi cần trả lời

- Khi nhiều khách cùng mua những SKU có số lượng hữu hạn, hệ thống giữ đủ mọi dòng của một đơn, chống đơn trùng và xử lý thanh toán/hết hạn cạnh tranh như thế nào?
- Khi giữ nguyên những quy tắc đó, thay đổi số tiến trình API, ngân sách kết nối PostgreSQL, cache và giới hạn tải ảnh hưởng thế nào đến thông lượng, p95/p99 và khả năng phục hồi?

Tên đề tài là “Tối ưu hóa tầng API trong hệ thống Flash Sale phân tán sử dụng Go và Gin”. Trong mã và tài liệu, sản phẩm mang tên **SaleScale**, còn thư mục dự án là **ScalingAPI**. Báo cáo nên giải thích quan hệ này một lần và dùng tên nhất quán. “Phân tán” ở đây thể hiện ở nhiều tiến trình API dùng chung PostgreSQL/Redis và các worker trao đổi qua RabbitMQ; không cần chuyển hệ thống thành microservices để phù hợp tên đề tài.

### 2.2. Phạm vi và thước đo

Nguồn yêu cầu chính là [PRD](../docs/product/prd.md), sau đó đến [spec](../docs/spec.md), [kiến trúc](../docs/technical/architecture.md), [mô hình dữ liệu](../docs/technical/data-model.md), [OpenAPI](../docs/technical/api/openapi.yaml), [kiểm thử](../docs/technical/testing.md) và [truy vết](../docs/technical/traceability.md). Tài liệu `research/` là đầu vào lịch sử; không lấy một ý cũ ở đó để ghi đè quyết định hiện tại.

| Nội dung           | Điều kiện cần thể hiện trong báo cáo                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phạm vi sản phẩm | Một cửa hàng, một kho, giỏ nhiều SKU; thanh toán mô phỏng; giao diện khách và quản trị phục vụ demo                                                             |
| Tính đúng        | INV-01–12 không vi phạm trong các bài kiểm thử và lần đo được công bố; không biến kết quả kiểm thử thành lời khẳng định đúng với mọi tình huống |
| Checkout            | Giữ đủ mọi dòng hoặc từ chối toàn bộ; PostgreSQL quyết định giá, tồn, quota và giới hạn mua                                                                   |
| Retry               | Cùng ý định và cùng idempotency key không tạo thêm đơn; mất phản hồi phải được xử lý rõ                                                                    |
| DEC-14              | Tại tải tham chiếu đã công bố: p95 checkout ≤ 500 ms, p99 ≤ 1.000 ms, lỗi hệ thống < 1%                                                                             |
| DEC-15              | Tại tải tham chiếu: 95% reservation được giải phóng trong 30 giây sau hạn                                                                                             |
| Mở rộng           | So ít nhất 1 và 2 API instance, ghi rõ tài nguyên từng tiến trình và tổng kết nối DB                                                                               |
| Thông báo         | Checkout không chờ broker; event không mất khi RabbitMQ gián đoạn; đo độ trễ và gửi bù                                                                            |
| Triển khai         | Compose là lab; AKS là cloud target theo [ADR-006](../docs/decisions/006-aks-cloud-target.md)                                                                                  |

Không bổ sung thanh toán thật, nhiều kho, sharding, HPA, HA database hay service mesh vào đợt hoàn thiện này. Những phần đó không giúp trả lời trực tiếp hai câu hỏi trên và nằm ngoài phạm vi đã chốt.

## 3. Hiện trạng có thể xác nhận

### 3.1. Khung báo cáo

[CONTENT.md](CONTENT.md) đã có câu hỏi nghiên cứu, cấu trúc sáu chương, gợi ý hình/bảng và cách diễn giải kết quả cũ. Có thể tiếp tục dùng đề cương này.

Tuy nhiên, các chương trong [sections/chapters/](sections/chapters/), tóm tắt và các phụ lục vẫn dùng `\placeholder`. Trong [main.tex](main.tex), `\showplaceholderfalse` khiến vị trí trống không hiện lời nhắc và `\groupnumber{[Số nhóm]}` chưa được điền. Vì vậy, biên dịch được PDF chưa đồng nghĩa với báo cáo đã có nội dung. [references.bib](references.bib) mới có lời hướng dẫn, chưa có mục tài liệu tham khảo; lệnh in danh mục cũng đang được chú thích. Ngoài ra, [05-performance.tex](sections/chapters/05-performance.tex) hiện mới có các mục E0, E2, E3, E4; cần bổ sung mục riêng cho phép đo DEC-15 (giải phóng reservation) và kịch bản lỗi/thông báo (LOAD-08/10).

Cần giữ khung hiện tại, bật tạm `\showplaceholdertrue` trong quá trình soạn để không bỏ sót mục trống, viết nội dung vào từng mục và bổ sung nguồn trích dẫn cho lý thuyết. Không cần đổi toàn bộ bố cục.

### 3.2. Mã nguồn và mức bằng chứng

| Mảng                     | Đã thấy trong mã/tài liệu                                                                                                                                                                                                                                                             | Điều chưa nên kết luận                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout nhiều SKU       | [checkout_service.go](../app/backend/internal/module/order/checkout_service.go) dùng giao dịch PostgreSQL, lưu kết quả idempotency, tạo snapshot/reservation; [checkout_quote.go](../app/backend/internal/module/cart/checkout_quote.go) sắp thứ tự khóa inventory, quota và usage | Có mã và test không thay thế kết quả chạy đồng thời trên bản giao cuối                                                                                       |
| Vòng đời đơn         | [lifecycle.go](../app/backend/internal/module/order/lifecycle.go) gom đường kết thúc đơn; [expiry.go](../app/backend/internal/module/order/expiry.go) quét theo hạn, khóa `SKIP LOCKED`, xử lý từng đơn trong giao dịch                                                     | Chu kỳ quét 5 giây không chứng minh 95% reservation được giải phóng trong 30 giây dưới tải                                                                   |
| Thông báo               | Có [outbox/publisher/consumer](../app/backend/internal/notification/), lệnh chạy publisher và notification worker, metric backlog/delivery lag, test broker lỗi và redelivery                                                                                                          | Bộ image/Compose hiện tại chưa vận hành trọn chuỗi này; chưa có E1 và LOAD-10 trong bộ đo k6                                                                 |
| Cache và giới hạn tải | Có [cache](../app/backend/internal/cache/catalog_cache.go), [limiter](../app/backend/internal/ratelimit/limiter.go), test tương ứng và bật/tắt qua cấu hình                                                                                                                          | Redis không giữ tồn kho có thẩm quyền; p95 giảm dưới tải đọc không chứng minh checkout thuần tăng công suất                                              |
| Quan sát                 | Có [listener Prometheus và DB pool stats](../app/backend/internal/metrics/server.go), metric checkout, expiry, outbox và consumer                                                                                                                                                         | Chưa thấy cấu hình thu chuỗi thời gian Prometheus/Grafana trong Compose hiện tại; CPU/RAM container chưa đủ để giải thích chính xác truy vấn/khóa chậm |
| Kiểm chứng dữ liệu    | Có [12 oracle](../app/backend/internal/verification/oracles.go), lệnh `verify-invariants` và nhiều test integration/concurrency                                                                                                                                                        | Oracle sau tải là kiểm tra trạng thái tại thời điểm chạy; không tự phát hiện mọi vi phạm thoáng qua đã biến mất                                       |
| Frontend                  | Có React/Vite, checkout, thanh toán mô phỏng, inbox và quản trị; Playwright có các hành trình khách, simulator, kho, thông báo                                                                                                                                                | Chưa thấy hành trình trình duyệt riêng cho quản trị cửa hàng/danh mục/đơn/đối soát                                                                        |
| Lab hiệu năng           | Có [Dockerfile backend](../app/backend/Dockerfile), [Compose](../docker-compose.yaml), NGINX 1/2 API và [k6](../tests/load/README.md) cho LOAD-01/02/03/04/05/09                                                                                                                             | Chưa có workload k6 cho LOAD-06/07/08/10; lab benchmark chưa phải bản demo đầy đủ                                                                                 |
| Cloud                     | Có quyết định AKS và yêu cầu bàn giao                                                                                                                                                                                                                                               | Chưa tìm thấy manifest/IaC AKS trong cây mã được rà; chưa có bằng chứng triển khai cloud                                                                     |

### 3.3. Bằng chứng cũ dùng được đến đâu?

[Kết quả Phase 07](../docs/technical/benchmark-phase-07.md) ghi đợt đo 05–06/12/2026 trên Windows/Docker Desktop, PostgreSQL giới hạn 2 CPU; k6 chạy cùng máy. Những số sau là **kết quả đã ghi trong tài liệu**, không phải kết quả mới được xác minh:

| Phép so sánh cũ                                    | Kết quả ghi nhận                                                                       | Ý nghĩa có thể khai thác                                            |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| LOAD-01, tải chào 25 hành trình/s                 | Trung vị p95 của E0 1×10 kết nối: 180 ms; E2 2×10: 403 ms; E2 2×5: 192 ms          | Thêm API và thêm tổng kết nối DB không tự làm API nhanh hơn    |
| LOAD-03, 300 VU tranh 250 suất                       | E0/E2 đều tạo 250 đơn                                                                | Bằng chứng về quota ở workload một SKU; cần test nhiều SKU riêng |
| LOAD-04, 150 lượt đọc/s + 10 hành trình đặt/s | Trung vị p95 checkout E2/E3: 550/29 ms                                                   | Cache giảm cạnh tranh DB khi có nhiều lượt đọc trùng nhau       |
| LOAD-09, tải chào 22 → 88 → 22 hành trình/s     | Pha quá tải: E2 tạo 2.292 đơn, p95 3.421 ms; E4 tạo 728–805 đơn, p95 392–508 ms | Đánh đổi giữa từ chối sớm, số đơn được nhận và độ trễ |

Các giới hạn cần giữ khi trích dẫn:

- Thư mục `tests/load/results/` **không có trong checkout này**. Tài liệu ghi kết quả gốc không được commit. Cần tìm lại bản gốc hoặc đo lại, không thể tái tạo các mẫu đo từ bảng tổng hợp.
- Đợt đo cũ diễn ra trước khi hợp nhất thông báo Phase 06. Không gán kết quả đó cho toàn bộ mã nguồn HEAD hiện tại.
- E0 lần thứ ba ở tải tham chiếu bị nhiễu do chạy unit test cùng máy. Nên đo lại đủ ba lần sạch; không chỉ bỏ điểm xấu để tăng sức thuyết phục.
- E2 của LOAD-09 chỉ đo một lần, E4 đo ba lần; số lượt k6 không phát được do thiếu VU cũng khác nhau. Chưa đủ để quy toàn bộ chênh lệch cho rate limit.
- 429 cũ nằm ở giỏ/preview, không ở bước `POST /orders`. Không mô tả kết quả đó là đã kiểm chứng ngân sách riêng của API đặt đơn.
- Những lần thăm dò không có oracle phải được ghi riêng. Không mở rộng kết luận “0 vi phạm” sang các lần chưa kiểm tra.

### 3.4. Những ghi chú tiến độ cần cập nhật

[docs/README.md](../docs/README.md) còn ghi chưa triển khai tính năng. [Phase 08](../docs/plans/phases/phase-08-delivery.md) còn ghi Dockerfile/Compose rỗng theo lần rà tháng 11, trong khi hiện đã có image backend và lab. Phase 07 và hướng dẫn k6 vẫn ghi E1 chờ Phase 06, dù mã thông báo đã có.

Đây là độ lệch tài liệu, không phải bằng chứng tính năng bị thiếu. Cập nhật trạng thái sau khi chạy xác minh; tách rõ **đã viết mã**, **đã kiểm thử**, **đã đo** và **đã nghiệm thu**. `OPEN-02` về đối soát muộn và `OPEN-03` về độ trễ thông báo vẫn cần nhóm chốt theo PRD. Ngoài ra, [PRD](../docs/product/prd.md) hiện có đánh số trùng mã `BR-46`–`BR-49` giữa mục 6.6 (thanh toán) và mục 6.8 (thông báo), cần chỉnh/ánh xạ thống nhất ở G1-01 để Phụ lục B (ma trận truy vết) không trùng mã; thư mục rỗng `app/backend/cmd/schema-check/` cũng cần được dùng cho kiểm tra tương thích schema hoặc dọn sạch trước khi bàn giao.

## 4. Các khoảng trống nên xử lý trước khi đo

### 4.1. Bộ container chưa chạy đầy đủ chức năng thông báo

Dockerfile backend mới build API, expiry worker, migrate, seed, bench-seed và verify-invariants; chưa build `cmd/outbox-publisher` và `cmd/notification-worker`. Compose có RabbitMQ ở môi trường local, nhưng profile bench chưa có hai worker thông báo và chưa có frontend.

Đáng chú ý, checkout hiện gọi `notification.InsertOrderStatusEvent` ngay trong giao dịch. Nếu đo HEAD bằng lab hiện tại, outbox có thể tăng mà không được xử lý. Đó là một cấu hình cần ghi rõ, không thể coi là bản đầy đủ đã đo luồng thông báo.

**Việc cần làm:** thêm đúng hai binary và service còn thiếu, nối cấu hình RabbitMQ, thu metric; chuẩn bị cách phục vụ frontend qua gateway cho demo. Kiểm rằng tạo đơn → outbox → RabbitMQ → inbox chạy được, kể cả sau khi khởi động lại worker.

### 4.2. Công cụ đo còn có thể làm lệch cách hiểu kết quả

Đối chiếu [run-bench.sh](../tests/load/run-bench.sh), [checkout.js](../tests/load/lib/checkout.js), [summary.js](../tests/load/lib/summary.js) và [summarize.mjs](../tests/load/summarize.mjs) cho thấy:

| Điểm cần sửa/kiểm tra                                                                         | Vì sao ảnh hưởng báo cáo                                                                                                           | Điều kiện hoàn thành                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `classify()` gom các status chưa nhận diện vào `business_rejection`                       | 401/403/404 hoặc HTTP bất thường có thể bị hiểu thành hết hàng hợp lệ                                                       | Phân loại theo status và mã lỗi dự kiến; status ngoài dự kiến làm run không hợp lệ; có kiểm tra nhỏ cho bộ phân loại |
| `orders_placed` tăng một lần sau vòng retry nếu kết quả cuối là 201, chưa tách replay | 201 có thể là phản hồi phát lại; bộ đếm chưa phân biệt phản hồi này với tạo mới, dù không tăng ở mỗi lần retry  | Tách created/replayed theo header, đối chiếu số đơn duy nhất trong DB; kiểm riêng retry mất phản hồi                        |
| Lỗi giỏ/preview cũng ghi vào `checkout_duration`, `checkout_outcomes`                      | Khi lọc sai, độ trễ bước chuẩn bị bị gộp vào độ trễ đặt đơn                                                            | Bảng checkout lọc `step:order`; đo toàn hành trình bằng metric riêng nếu cần; ghi rõ mẫu số của tỷ lệ lỗi             |
| `run-bench.sh` và `summarize.mjs` lọc tên container chứa chuỗi cứng `scale-api-ecommerce` | Có thể không ghi hoặc không phân tích được stats khi clone/đặt Compose project tên khác                                  | Chọn container theo project/service hoặc ID thực tế ở cả hai script; kiểm file stats có mẫu trước run chính             |
| `summarize.mjs` chưa lọc `step:order`, chưa đọc `dropped_iterations` và chưa tính trung vị/min–max | Bảng tổng hợp dễ gộp bước chuẩn bị và thiếu số liệu lặp lại để vẽ biểu đồ Chương 5                                    | Nâng cấp `summarize.mjs` lọc đúng `step:order`, đọc `dropped_iterations`, tính trung vị & khoảng min–max và xuất dữ liệu bảng/biểu đồ |
| Oracle thất bại chỉ in thông báo rồi script tiếp tục                                       | Một lượt đo có thể bị đưa vào tổng hợp dù bất biến lỗi; lỗi chạy oracle cũng cần phân biệt với vi phạm dữ liệu | Vẫn lưu log, nhưng đánh dấu run lỗi và trả mã thoát phù hợp; bộ tổng hợp không gộp run thiếu oracle/hỏng             |
| Metadata ghi sau vòng chạy và theo tên chung của loạt                                        | Dễ thiếu bối cảnh nếu bị ngắt hoặc ghi đè khi chạy lại                                                                       | Lưu manifest riêng từng run trước khi đo: commit/image, config, seed, tool version, kết quả và trạng thái kết thúc          |
| LOAD-01/02 gộp giai đoạn tăng tải vào cùng scenario; LOAD-04 chưa tách warm-up riêng     | p95 và thông lượng toàn run không đồng nghĩa với chỉ số ở tải ổn định                                                   | Tách hoặc gắn nhãn giai đoạn tăng tải và giai đoạn giữ tải; ghi rõ cửa sổ đo cho mọi bảng                             |
| Summary chưa xuất riêng `dropped_iterations` bằng bộ lọc hiện tại                        | Tải chào có thể khác nhiều tải thực sự được phát                                                                            | Tổng hợp chỉ số này từ JSON cho từng pha; giữ nguyên JSON gốc                                                                  |

Những sửa đổi này ưu tiên độ tin cậy của phép đo, không nhằm làm số đẹp hơn. Cần giữ kết quả cũ với tên và ngày đo cũ để không lẫn hai quy trình.

### 4.3. Metric expiry hiện tại chưa đủ để chứng minh DEC-15

[metrics.go của expiry worker](../app/backend/cmd/expiry-worker/metrics.go) quan sát **độ trễ lớn nhất mỗi chu kỳ** (`salescale_expiry_cycle_max_lateness_seconds`), không phải mỗi reservation. Không thể lấy p95 của histogram này rồi gọi đó là p95 giải phóng reservation.

**Việc cần làm:** ưu tiên dùng `orders.expires_at` và `inventory_reservations.released_at` đã có để đối chiếu từng reservation của các đơn hết hạn trong tập thử. Không gộp các đơn hủy sớm hay đã bán vào tỷ lệ giải phóng do hết hạn. `released_at` được ghi trong transaction trước commit, nên phải nêu giới hạn này khi dùng nó đại diện cho thời điểm hàng thực sự được giải phóng; bổ sung phép quan sát sau commit nếu cần đo độ trễ đó. Nếu đo theo đơn, phải giải thích và tính trọng số số reservation của từng đơn. Mẫu đo phải bao gồm các reservation còn treo quá ngưỡng, tránh chỉ tính những bản ghi đã giải phóng thành công. Giữ hạn thanh toán 5 phút như nghiệp vụ; không rút ngắn hạn chỉ để bài đo chạy nhanh.

### 4.4. Các vấn đề cũ cần xác minh lại

[Biên bản Phase 06](../docs/technical/verification-phase-06.md) ghi 7/8 bài trình duyệt đạt, còn timeout phân trang kho; đồng thời ghi INV-12 lỗi ở 3 SKU fixture trên DB phát triển. Đây là **ghi nhận lịch sử**, chưa khẳng định lỗi còn tái hiện hôm nay.

Trước đợt đo mới, tái hiện pagination trên DB test riêng có dữ liệu cố định; kiểm oracle trên DB lab vừa seed. Nếu DB phát triển vẫn sai, truy nguyên fixture/ledger và lập cách sửa có lưu bằng chứng. Không xóa dữ liệu thật hay sửa số dư chỉ để oracle chuyển xanh. DB lab sạch đạt không chứng minh DB phát triển đã được sửa.

### 4.5. Các điểm kỹ thuật tầng API/DB cần chuẩn bị trước khi đo

Đối chiếu mã nguồn backend và cấu hình lab cho thấy một số điểm ảnh hưởng trực tiếp tới PERF-01/02/03 và khả năng vận hành (chi tiết mã mục `R18`–`R23` nằm ở [ra-soat.md](../ra-soat.md)):

- **Giới hạn thời gian chờ khóa và truy vấn (`R23`):** Trong [checkout_service.go](../app/backend/internal/module/order/checkout_service.go), `SET LOCAL lock_timeout = '2s'` chỉ áp cho bước chèn `idempotency_records`, sau đó bị đặt lại `SET LOCAL lock_timeout = DEFAULT` trước khi gọi `cart.LockAndQuote`. Khi gặp tải SKU nóng (`LOAD-02`), giao dịch chờ khóa không bị chặn sớm mà chờ tới timeout 30 giây của NGINX, dễ làm cạn DB pool. [postgres.go](../app/backend/internal/database/postgres.go) cũng chưa cấu hình `statement_timeout`. Cần chốt chính sách `lock_timeout`/`statement_timeout` hữu hạn cho bước khóa tồn kho và kiểm thử rõ hành vi lỗi/retry.
- **Thu thống kê truy vấn DB (`R18`, `R19`):** `bench-postgres` trong [docker-compose.yaml](../docker-compose.yaml) chưa bật `-c shared_preload_libraries=pg_stat_statements`, và Compose chưa có Prometheus thu chuỗi thời gian metric. Cần bật sẵn trong Giai đoạn 1 để Giai đoạn 2 thu được bằng chứng truy vấn, chờ khóa, pool và backlog cho PERF-02.
- **Vận hành an toàn khi khởi động/dừng (`R20`, `R21`):** [cmd/api/main.go](../app/backend/cmd/api/main.go) chưa xử lý graceful shutdown (`SIGTERM` + `http.Server.Shutdown`), còn [health/controller.go](../app/backend/internal/module/health/controller.go) mới chỉ ping DB mà chưa kiểm tra tương thích schema (tránh sự cố lệch migration như `R03`).

## 5. Giai đoạn 1: Chốt phạm vi và chuẩn bị phiên bản đo

Thứ tự dưới đây thống nhất với [ra-soat.md](../ra-soat.md) theo 4 chặng để bảo đảm hoàn thành đường găng đo lường, kiểm chứng và hạ tầng triển khai trước khi làm các hạng mục bổ sung.

**Các quyết định phạm vi đã chốt cho đợt hoàn thiện này:**

- **Thiết kế thực nghiệm E1 (Phương án A):** dùng mã nguồn HEAD (đã ghi outbox trong checkout) làm mốc đo mới cho đợt đo lại; đo riêng `LOAD-10` để đánh giá độ trễ giao thông báo (`OPEN-03`), backlog outbox/queue và khả năng gửi bù khi RabbitMQ gián đoạn. Ghi rõ trong phần hạn chế của báo cáo rằng chưa dựng nhánh ghi thông báo trực tiếp đồng bộ để đối chứng `E1`.
- **Phạm vi cloud AKS:** giữ triển khai cloud mục tiêu trên AKS theo [ADR-006](../docs/decisions/006-aks-cloud-target.md); chuẩn bị manifest Kubernetes, NGINX Gateway Fabric, Dockerfile frontend và runbook ngay trong Giai đoạn 1 (`G1-08` / `R22`).
- **Mức ưu tiên upload ảnh (`R08`) và hoàn thiện UX nhẹ (`R13`–`R17`):** đẩy xuống cuối Giai đoạn 1, chỉ làm sau khi đã chốt toàn bộ đường găng `G1-01`–`G1-08` và sửa lỗi hiển thị quan trọng (`R04`–`R06`) nếu còn thời gian.

| Mã   | Việc cần làm và nơi tác động                                                                                                                  | Sản phẩm bàn giao / điều kiện đạt                                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1-01 | Chốt bảng yêu cầu theo PRD, truy vết, Phase 06–08; thống nhất tên sản phẩm, `OPEN-02`, cách đo `OPEN-03`, Phương án A cho E1 và sửa trùng mã `BR-46`–`BR-49` | Một bảng mục tiêu → mã/test → bằng chứng → còn thiếu; không đổi ngưỡng DEC-14/15; ma trận truy vết không trùng mã                         |
| G1-02 | Sửa rò rỉ cache/storage giữa tài khoản (`R01`, `R07`); chạy lại cổng chất lượng BE/FE, TEST-01–29 và oracle trên DB riêng; xử lý `R02`/`R03` trên bản sao và tái kiểm `R12` | Log gắn commit; đổi tài khoản không lộ giỏ/PII; không bỏ qua test do thiếu DB/RabbitMQ; hành trình quản trị P1 và phân trang kho có bằng chứng |
| G1-03 | Hoàn thiện Dockerfile BE (đủ 2 worker thông báo), Dockerfile FE, Compose có Prometheus (`R09`, `R19`), bật `pg_stat_statements` trên `bench-postgres`; bổ sung graceful shutdown (`R20`), kiểm tra tương thích schema (`R21`, dùng/dọn `cmd/schema-check`) và giới hạn `lock_timeout`/`statement_timeout` (`R23`) | Dựng sạch được bản demo đầy đủ kèm quan sát metric nội bộ; tạo đơn và nhận inbox; DB/metrics không công khai; API dừng an toàn và phát hiện lệch schema |
| G1-04 | Sửa các điểm công cụ đo ở mục 4.2 trên `checkout.js`, `summary.js`, `run-bench.sh` và `summarize.mjs` (`R10`); cập nhật tài liệu và self-check liên quan | Một lần chạy thử ngắn có đủ `.json`, log, stats, oracle, manifest; tách created/replay, lọc `step:order`, xuất `dropped_iterations` và bảng tổng hợp chuẩn |
| G1-05 | Hoàn thiện đo DEC-15 và các kịch bản `LOAD-06/07/08/10` (`R11`) bằng cách tái dùng helper/fixture hiện có                                            | Có mô tả tải, thời gian, oracle và tiêu chí cho từng kịch bản; fault/recovery và delivery lag thông báo đo được thay vì chỉ kiểm mã HTTP      |
| G1-06 | Bổ sung metric chi tiết transaction/lock (`R18`) và bộ truy vấn đọc `pg_stat_statements`/lock/pool; kiểm chứng các giả thuyết tối ưu ở baseline rồi chọn tối đa một thay đổi có căn cứ | Script thu và bảng truy vấn tốn thời gian/lượt gọi, pool wait, lock wait; nêu rõ kết quả giả thuyết (session lookup, vòng lặp `createOrderSnapshots`/`reserveQuote`, `getOwnedOrder`) hoặc lý do giữ nguyên code |
| G1-07 | Sửa các lỗi hiển thị quan trọng cho demo (`R04`–`R06`), chốt phiên bản dùng đo và cấu hình so sánh; cập nhật ghi chú tiến độ cũ                     | Commit/image cố định, migration/seed rõ; bảng đối chiếu cấu hình đo mới không mâu thuẫn kết quả Phase 07; luồng mua/quản trị nhất quán      |
| G1-08 | Chuẩn bị cấu hình triển khai cloud AKS (`R22`) theo ADR-006: manifest API/3 worker/frontend, NGINX Gateway Fabric/Ingress, ConfigMap/Secret mẫu, migration Job và runbook tạo/kiểm/dọn tài nguyên | Manifest hợp lệ, không chứa bí mật thật; người thực hiện có thể dựng, kiểm tra readiness/cookie/CSRF/HTTPS và dọn sạch tài nguyên ở Giai đoạn 2 |

*Hạng mục tùy chọn cuối Giai đoạn 1 (chỉ làm sau khi hoàn tất `G1-01`–`G1-08` nếu còn thời gian):* `R08` (upload ảnh từ thiết bị + object storage) và `R13`–`R17` (cải thiện UX phụ). Không để các mục này làm chậm mốc bước sang Giai đoạn 2.

Với G1-06, ưu tiên quan sát DB bằng `pg_stat_statements` và `EXPLAIN (ANALYZE, BUFFERS)` trong lab. Đợt đo cũ chỉ ra PostgreSQL 2 CPU là điểm nghẽn chính; các giả thuyết cần đối chiếu bằng số liệu gồm chi phí tra session mỗi request (khoảng 8 HTTP request/đơn), vòng lặp `INSERT`/`UPDATE` từng dòng SKU ở `createOrderSnapshots`/`reserveQuote`, lệnh đọc lại `getOwnedOrder` sau insert và tác động của `lock_timeout`. Chỉ profile Go nếu số liệu cho thấy CPU/heap Go đáng chú ý. Không thêm tầng cache session hoặc chuyển quyền quyết định tồn kho sang Redis.

Nếu thử cải tiến rate limit, đo trước một cấu hình chỉ bật ngân sách checkout để xác định ảnh hưởng của nhóm giỏ; sau đó mới cân nhắc đổi cách tính ngân sách. Thay đổi hành vi phải cập nhật cấu hình/hợp đồng/test liên quan. Đây là phép thử tiếp theo, chưa phải cam kết rằng cách đó sẽ nhận nhiều đơn hơn.

**Cổng kết thúc giai đoạn 1:** bản đầy đủ chạy được, kiểm thử nghiệp vụ liên quan đạt, oracle lab sạch, công cụ đo qua lần chạy thử ngắn và nhóm biết chính xác mỗi cấu hình khác nhau ở điểm nào. Nếu một phần chưa đạt, ghi là tồn đọng; không chuyển nó thành kết luận đã hoàn thành trong báo cáo.

## 6. Giai đoạn 2: Triển khai, chạy và lưu số liệu (Triển khai theo bản kế hoạch)

### 6.1. Tách môi trường và chốt cách gọi baseline

- **Lab Compose:** nơi so sánh có kiểm soát, thay từng yếu tố và lặp lại phép đo. Giữ lab cũ để tham chiếu, tạo mã đợt đo mới cho HEAD sau khi sửa.
- **AKS:** kiểm khả năng triển khai nhiều pod, cấu hình HTTPS/cookie/CSRF, kết nối DB/Redis/RabbitMQ và worker theo ADR-006. Có runbook tạo, kiểm tra và dọn tài nguyên sau demo. Ghi tài nguyên và thời gian sử dụng để quản lý chi phí.
- **Nếu đo cloud:** chạy một bộ kết quả cloud riêng. Không ghép baseline local với bản tối ưu cloud thành biểu đồ tăng tốc vì cấu hình máy, mạng và lưu trữ khác nhau.

PRD mô tả E1 là thêm outbox/RabbitMQ và so với cách ghi thông báo trực tiếp cho cùng tính năng. HEAD đã tích hợp outbox ngay trong checkout, và **tắt publisher hoặc broker không loại chi phí ghi outbox khỏi transaction**.

Theo quyết định đã chốt (**Phương án A**): đợt đo mới dùng HEAD (đã có outbox và đầy đủ 2 worker thông báo) làm mốc baseline `E0` của phiên bản hoàn chỉnh (ghi rõ commit và phân tách với số đo Phase 07 cũ). Không xây thêm một nhánh ghi thông báo trực tiếp đồng bộ chỉ để lấy đối chứng `E1`; thay vào đó đo chi tiết chi phí/độ trễ giao thông báo (`OPEN-03`), backlog và khả năng gửi bù khi RabbitMQ gián đoạn bằng `LOAD-10`, đồng thời ghi rõ thiếu đối chứng ghi đồng bộ `E1` vào mục hạn chế của báo cáo.

### 6.2. Ma trận đo đề xuất

| Câu hỏi                               | Cấu hình đối chứng                                                   | Workload                                | Chỉ số cần xem                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Điểm bão hòa ở đâu?              | 1 API, cache/limiter tắt; HEAD đã gồm outbox và worker thông báo     | LOAD-01, tăng tải từng mức          | Đơn mới/s, request/s, p50/p95/p99, lỗi, dropped iterations, DB CPU/pool/khóa                       |
| Nhiều API có giúp không?            | 1×10, 2×5, rồi 2×10 kết nối; các yếu tố khác cố định         | LOAD-01 và LOAD-02                     | Cả tải phân tán và SKU nóng; ghi 2 API cũng có tổng CPU API lớn hơn                          |
| Khan hiếm và retry có đúng?        | 1 và 2 API qua gateway                                                   | LOAD-03/05, test multi-SKU đồng thời | Số đơn duy nhất, quota, replay mismatch, hàng giữ sau từ chối, INV                              |
| Cache giúp khi nào?                   | 2 API cùng pool, chỉ khác cache                                        | LOAD-04                                 | Hit/miss, đọc/checkout p95/p99, DB CPU, cache lạnh và Redis lỗi                                    |
| Rate limit đánh đổi gì?            | Cùng 2 API/pool/cache, chỉ khác limiter                                | LOAD-09 ba pha                          | Đơn mới/s, 429 theo bước, lỗi, độ trễ, backlog và thời gian hồi phục                       |
| Hết hạn có đạt DEC-15?             | Tải tham chiếu, đơn giữ đủ hạn 5 phút; ghi số worker            | LOAD-06/07 và bài đo expiry          | Tỷ lệ reservation giải phóng trong 30 giây sau hạn, bản ghi còn treo, tranh chấp callback/hủy |
| Hệ thống khôi phục và gửi bù thông báo ra sao? | Tắt/bật từng phụ thuộc một (API/worker/Redis/RabbitMQ)           | LOAD-08 và LOAD-10                      | Checkout p95/p99 khi broker lỗi, outbox/queue backlog, delivery lag (`OPEN-03`), inbox không trùng/mất, thời gian gửi bù và INV |

Ưu tiên hoàn thành baseline, so pool/replica, cache, rate limit và DEC-15; tiếp theo là các kịch bản lỗi/thông báo. Khi không kịp làm đủ ma trận PRD, liệt kê phần thiếu và điều chỉnh phạm vi qua quyết định của nhóm, không báo đã nghiệm thu toàn bộ.

### 6.3. Quy trình cho mỗi lần chạy

1. Gán run ID duy nhất; ghi commit, image, migration, phiên bản công cụ và cấu hình trước khi bắt đầu.
2. Chỉ reset DB lab dành riêng; migrate, seed và ghi phân bố SKU/quota/tài khoản. Công cụ hiện dùng `DROP SCHEMA public CASCADE`, nên tuyệt đối không trỏ nó vào DB có dữ liệu cần giữ.
3. Khởi động đủ thành phần theo cấu hình; kiểm readiness từng API và worker. Oracle trước tải phải sạch.
4. Warm-up như nhau; ghi trạng thái cache. Cố định tải, thời lượng, VU và seed ngẫu nhiên nếu workload hỗ trợ. Không chạy test/build khác cùng lúc.
5. Đo latency theo outcome và bước; ghi tải chào, lượt thực phát, dropped iterations, số đơn mới và HTTP request/s. Thu chuỗi thời gian CPU/RAM, pool, khóa và backlog.
6. Đợi hoàn tất theo thời hạn đã định nghĩa cho bài đo; chạy oracle và truy vấn đối chiếu. Với expiry/recovery, ghi cả trạng thái ngay sau tải và sau thời gian chờ; tránh chỉ kiểm sau khi mọi tồn đọng đã tự hết.
7. Lưu toàn bộ kết quả, exit code và bất thường. Run hỏng vẫn giữ để giải thích, nhưng không gộp vào tập chạy hợp lệ.
8. Lặp **ít nhất ba lần cho mỗi cấu hình so sánh chính**. Báo từng lần, trung vị và khoảng min–max. Giữ cùng quy tắc xử lý lần nhiễu; không chọn riêng số đẹp.

Nên chạy k6 trên máy riêng khi có điều kiện. Nếu vẫn chạy cùng máy, ghi rõ tài nguyên và mức sử dụng của k6, đồng thời không đổi cách bố trí giữa hai vế đối chứng. Không diễn giải “25 hành trình/s được chào” thành “25 đơn/s đã tạo”, và không gọi tổng HTTP RPS là số đơn/s.

### 6.4. Bộ bằng chứng cần lưu

Mỗi run có manifest, JSON k6 đầy đủ, log tóm tắt, stats/metric, oracle trước/sau, truy vấn số đơn/quota/reservation và ghi chú bất thường. Lưu ở thư mục theo đợt đo và run ID; nếu không commit dữ liệu lớn, dùng kho lưu trữ bàn giao có đường dẫn ổn định và checksum. Không đưa secret hoặc thông tin người nhận vào artifact công khai.

Từ dữ liệu gốc, tạo bảng tổng hợp và biểu đồ bằng script để tái lập. Trung vị của p95 từng run phải được ghi đúng tên; đó không phải p95 tính trên tất cả request gộp lại. Số đơn đã thanh toán phải truy vấn/đếm riêng, vì workload tạo rồi hủy đơn không chứng minh năng lực hoàn tất thanh toán.

**Cổng kết thúc giai đoạn 2:** có dữ liệu gốc đủ tái lập cho các kết luận chính, các run có oracle và cấu hình rõ; có bằng chứng bản demo và AKS hoặc ghi rõ cloud chưa hoàn thành. Không lấy kết quả deployment thành bằng chứng hiệu năng nếu chưa đo.

## 7. Giai đoạn 3: Viết báo cáo từ bằng chứng

### 7.1. Nội dung có thể bắt đầu ngay

| Phần      | Nội dung nên viết                                                                               | Minh chứng/hình nên chuẩn bị                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Chương 1 | Bài toán flash sale, hai câu hỏi nghiên cứu, phạm vi, giả định và phương pháp đo    | Một tình huống hai giỏ đảo thứ tự SKU; bảng mục tiêu và tiêu chí                      |
| Chương 2 | Transaction/khóa, idempotency, mở rộng ngang/pool, cache, rate limit, p95/p99                   | Giải thích gắn với rủi ro thật; nguồn chính thức/học thuật được đọc và trích dẫn |
| Chương 3 | Use case, 12 bất biến, kiến trúc triển khai, ERD rút gọn, vòng đời đơn, quyền API     | Sơ đồ kiến trúc có PostgreSQL authoritative; phân biệt lab hiện có và cloud mục tiêu   |
| Chương 4 | Cách checkout lấy khóa, rollback/lưu từ chối, retry, kết thúc đơn, outbox và kiểm thử | Sequence diagram checkout/retry; state diagram đơn; bảng INV → test → kết quả                |

Chương 4 nên giải thích vài đoạn xử lý then chốt thay vì chép nhiều trang code. Dùng một ví dụ hai khách mua hai SKU theo thứ tự ngược nhau để nối phần lý thuyết, thứ tự khóa và kết quả kiểm thử. Ảnh UI minh họa hành vi người dùng; ảnh không thay cho bằng chứng đồng thời và oracle.

### 7.2. Nội dung phải đợi số đo cuối

Với mỗi mục chương 5, dùng cùng một mạch: **câu hỏi → giả thuyết → yếu tố thay đổi/giữ nguyên → kết quả → nguyên nhân có bằng chứng → giới hạn**.

Chuẩn bị tối thiểu các hình/bảng:

- Biểu đồ tải chào/thực đạt và p95/p99 theo mức tải của baseline.
- So sánh 1×10, 2×5, 2×10; trình bày cả tổng tài nguyên API và pool DB.
- Cache bật/tắt dưới tải hỗn hợp: độ trễ đọc/checkout cạnh mức sử dụng DB.
- Quá tải ba pha: số đơn mới, 429 theo bước và p95 trên cùng trục thời gian.
- Phân bố độ trễ giải phóng reservation và tỷ lệ đạt DEC-15.
- Bảng đúng nghiệp vụ sau tải và bảng backlog/gửi bù khi phụ thuộc lỗi.

Bổ sung vào [05-performance.tex](sections/chapters/05-performance.tex) các mục cho phép đo giải phóng reservation (DEC-15) và kịch bản chịu lỗi/thông báo qua outbox (`LOAD-08`/`LOAD-10`). Theo Phương án A đã chốt, không mở mục đối chứng đồng bộ E1 rỗng; ghi rõ phần thiếu đối chứng ghi thông báo trực tiếp E1 ở mục giới hạn (5.6 và 6.3). Trong khi soạn báo cáo, bật `\showplaceholdertrue` ở [main.tex](main.tex), điền đúng `\groupnumber` và hoàn thiện [references.bib](references.bib) trước khi tắt placeholder cho bản nộp cuối.

Chương 6 trả lời từng câu hỏi và đối chiếu GOAL-01–07 bằng mức **đạt / đạt trong phạm vi đã đo / chưa đủ bằng chứng**. Viết tóm tắt sau cùng. Đặt cấu hình chi tiết, lệnh tái lập, số từng run và ảnh demo vào phụ lục để phần chính tập trung vào lập luận.

### 7.3. Những câu cần tránh khi chưa có bằng chứng

| Không nên viết                             | Cách diễn đạt phù hợp hơn                                                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| “Go/Gin nhanh hơn công nghệ khác”       | “Hệ thống Go/Gin đạt … trong cấu hình …”; đồ án chưa so ngôn ngữ/framework          |
| “Hai API làm tăng gấp đôi hiệu năng” | Nêu số đo 1/2 API, tổng tài nguyên và giới hạn DB thực tế                                |
| “Redis giúp checkout nhanh gấp 20 lần”   | Giới hạn kết luận vào workload hỗn hợp và từng đợt đo có cấu hình tương ứng       |
| “Không bao giờ oversell”                  | “Không phát hiện oversell trong các kịch bản …, với oracle …”                            |
| “Rate limit tăng số đơn xử lý”        | Báo cả số đơn giảm, độ trễ và phục hồi; phân biệt từ chối sớm với lỗi hệ thống |
| “AKS bảo đảm chịu tải cao/HA”          | Nêu topology và phép đo thực tế; không suy ra HA từ nhiều API pod                          |

**Cổng kết thúc giai đoạn 3:** mỗi con số có run ID/nguồn; mọi kết luận có phạm vi áp dụng; hình/bảng có đơn vị và chú thích; thuật ngữ, tên hệ thống, endpoint, trạng thái khớp mã giao cuối; không còn placeholder, trích dẫn lỗi hay mục rỗng. Biên dịch LaTeX và đọc lại bản PDF, không chỉ kiểm exit code.

## 8. Việc nên bắt đầu ở phiên làm việc kế tiếp

Thực hiện Giai đoạn 1 theo 4 chặng thống nhất với [ra-soat.md](../ra-soat.md):

1. **Chặng 1 (`G1-01`, `G1-02`, `R01`, `R07`, `R02/R03`, `R12`):** chốt bảng yêu cầu/truy vết (sửa trùng `BR-46`–`BR-49`), sửa rò rỉ cache/storage tài khoản, chạy lại cổng chất lượng trên DB test riêng và xác minh pagination/INV-12.
2. **Chặng 2 (`G1-03`, `G1-08`, `R09`, `R19`–`R23`):** hoàn thiện Docker/Compose đủ chuỗi thông báo + Frontend + Prometheus + `pg_stat_statements`; bổ sung graceful shutdown, kiểm tra tương thích schema, giới hạn `lock_timeout`/`statement_timeout` và bộ manifest/runbook AKS.
3. **Chặng 3 (`G1-04`, `G1-05`, `G1-06`, `R10`, `R11`, `R18`):** sửa công cụ đo (`checkout.js`, `summary.js`, `run-bench.sh`, `summarize.mjs`), bổ sung kịch bản `DEC-15` và `LOAD-06/07/08/10`, metric transaction/lock và chạy smoke test kiểm đủ artifact.
4. **Chặng 4 (`G1-07`, `R04`–`R06`; sau đó mới xét tùy chọn `R08`, `R13`–`R17`):** sửa lỗi hiển thị tồn/giới hạn/giá cho demo, chốt commit/cấu hình đo và bắt đầu Giai đoạn 2 song song với viết chương 1–4.

Chưa có ngày nộp và ngân sách cloud nên tài liệu này không ấn định lịch theo ngày. Tiến độ nên tính theo đầu ra và các cổng ở trên; chỉ mở rộng tối ưu sau khi có baseline hợp lệ.

## 9. Phạm vi xác minh của lần rà soát này

Đã đọc đề cương và khung LaTeX, PRD và các tài liệu kỹ thuật/kế hoạch liên quan; đối chiếu các điểm chính trong checkout, khóa dữ liệu, lifecycle/expiry, thông báo, metric, container, workload k6 và test trình duyệt. Đã kiểm tra tình trạng Git trước khi viết. Các kiểm tra bổ sung đã chạy trong phiên này:

| Kiểm tra                                                                                                               | Kết quả                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Backend: `GOCACHE=/tmp/scalingapi-review-go-cache GOTOOLCHAIN=local GOPROXY=off go build ./...` tại `app/backend/` | Đạt, exit code 0; dùng Go 1.27.5 có sẵn, không tải thêm dependency                           |
| Frontend: `bun run typecheck`                                                                                         | Đạt                                                                                                |
| Frontend: `bun run lint`                                                                                              | Đạt                                                                                                |
| Frontend: `bun run test`                                                                                              | 267 test đạt, 0 lỗi trên 46 file; đây là test trong `src/test`, không phải Playwright E2E |

Build và test frontend đạt là tín hiệu tốt về trạng thái mã hiện tại, nhưng chưa thay thế cổng kiểm thử nghiệp vụ có PostgreSQL/RabbitMQ.

Chưa chạy lại kiểm thử tích hợp có DB/RabbitMQ, trình duyệt, benchmark, triển khai AKS hoặc biên dịch PDF trong phiên này. Không sửa mã ứng dụng hay dữ liệu. Các bất thường từ biên bản cũ cần được tái hiện trước khi quy thành lỗi của HEAD.

Một subagent đã review độc lập nội dung và đối chiếu mã nguồn. Bản này đã được chỉnh theo góp ý về cửa sổ lấy mẫu tải, cách đếm created/replayed, tận dụng timestamp expiry sẵn có và cách diễn đạt. Các liên kết nội bộ đã được kiểm tra tồn tại; công cụ rà tiếng Việt đã được chạy và các gợi ý được đọc lại theo ngữ cảnh kỹ thuật. Thông tin thêm sau bản đầu là kết quả kiểm tra thực tế và nhận xét review, không thay đổi các số đo lịch sử.
