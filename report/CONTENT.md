# Đề cương báo cáo Đồ án 1 (SE121) · SaleScale

**Tên đề tài theo [PRD](../docs/product/prd.md)**

Tối ưu hóa tầng API trong hệ thống phân tán (Scaling the API Layer)

**Câu hỏi chính**

Khi nhiều khách cùng mua những mặt hàng cuối cùng, SaleScale giữ đủ hàng cho một đơn nhiều SKU bằng cách nào? Với điều kiện đó, giải pháp nào giúp API đặt đơn phục vụ được nhiều khách hơn, phản hồi nhanh hơn hoặc phục hồi sớm hơn sau quá tải?

## Cây mục lục đề xuất

```text
SaleScale · Đồ án 1 (SE121)
├── Phần đầu
│   ├── Trang bìa, lời cảm ơn và tóm tắt
│   └── Mục lục, danh sách hình, bảng và từ viết tắt
│
├── Chương 1. Tổng quan đề tài
│   ├── 1.1 Bối cảnh và lý do chọn đề tài
│   ├── 1.2 Mục tiêu và câu hỏi nghiên cứu
│   ├── 1.3 Phạm vi và giả định
│   └── 1.4 Phương pháp thực hiện và bố cục báo cáo
│
├── Chương 2. Cơ sở lý thuyết
│   ├── 2.1 Giao dịch và khóa dữ liệu khi có tranh chấp
│   ├── 2.2 Mở rộng ngang và kiểm soát tải
│   ├── 2.3 Transactional outbox và hàng đợi thông điệp
│   └── 2.4 Chỉ số đánh giá hiệu năng và tính đúng
│
├── Chương 3. Phân tích và thiết kế hệ thống
│   ├── 3.1 Tác nhân và chức năng chính
│   ├── 3.2 Quy tắc nghiệp vụ và bất biến dữ liệu
│   ├── 3.3 Kiến trúc tổng thể
│   ├── 3.4 Mô hình dữ liệu
│   ├── 3.5 Vòng đời đơn hàng
│   └── 3.6 Thiết kế API và phân quyền
│
├── Chương 4. Hiện thực hệ thống
│   ├── 4.1 Từ giỏ hàng đến bước xem trước đơn
│   ├── 4.2 Đặt đơn nhiều SKU trong một giao dịch
│   ├── 4.3 Chống tạo đơn trùng
│   ├── 4.4 Thanh toán mô phỏng, hủy đơn và hết hạn
│   ├── 4.5 Gửi thông báo qua outbox và RabbitMQ
│   ├── 4.6 Cân bằng tải, bộ nhớ đệm và giới hạn tần suất
│   ├── 4.7 Kiểm thử và kiểm chứng dữ liệu
│   └── 4.8 Đóng gói và triển khai
│
├── Chương 5. Thực nghiệm và đánh giá
│   ├── 5.1 Môi trường và quy trình đo
│   ├── 5.2 Tải tham chiếu và điểm bão hòa
│   ├── 5.3 Số tiến trình API và số kết nối cơ sở dữ liệu
│   ├── 5.4 Ảnh hưởng của bộ nhớ đệm
│   ├── 5.5 Giới hạn tần suất khi quá tải
│   ├── 5.6 Tính đúng và khả năng phục hồi
│   └── 5.7 Thảo luận và giới hạn của kết quả
│
├── Chương 6. Kết luận và hướng phát triển
│   ├── 6.1 Kết quả đạt được
│   ├── 6.2 Hạn chế
│   └── 6.3 Hướng phát triển
│
├── Tài liệu tham khảo
└── Phụ lục
    ├── A. Phân công công việc
    ├── B. Truy vết yêu cầu, bất biến và kiểm thử
    ├── C. Cấu hình và số liệu chi tiết các lần đo
    └── D. Hướng dẫn cài đặt và giao diện demo
```

## Cách triển khai nội dung

**Tình huống mở bài đề xuất**

> Kho còn một chiếc áo và một đôi giày. Khách thứ nhất chọn áo rồi chọn giày. Khách thứ hai chọn giày rồi chọn áo. Hai người cùng bấm đặt hàng. Nếu mỗi giao dịch giữ trước một món, cả hai có thể phải chờ nhau. SaleScale cần tạo đúng một đơn đủ hai món, trả kết quả rõ ràng cho người còn lại và xử lý được cả trường hợp người mua gửi lại yêu cầu vì mất phản hồi.

Tình huống hai giỏ ngược thứ tự có trong [kiểm thử đồng thời](../app/backend/test/order_checkout_concurrency_test.go) với hai SKU, mỗi SKU còn một đơn vị. Dùng cùng ví dụ ở mục 4.2 để vẽ thứ tự lấy khóa và ở mục 4.7 để cho thấy dữ liệu sau giao dịch. Phần gửi lại yêu cầu có [bộ kiểm thử riêng](../app/backend/test/order_checkout_idempotency_test.go).

| Chương | Gợi ý độ dài | Nội dung và minh chứng nên chuẩn bị |
| --- | --- | --- |
| 1 | 3–4 trang | Nêu hai câu hỏi ở đầu đề cương. Khoanh phạm vi một cửa hàng, một kho và thanh toán mô phỏng. Dựa vào [Project Charter](../docs/research/ProjectCharter.md) và [PRD, mục 1–4](../docs/product/prd.md). |
| 2 | 4–5 trang | Giải thích mỗi khái niệm bằng một rủi ro trong ví dụ trên. Lập bảng tiêu chí theo PRD mục 14.6. Ở tải tham chiếu, mục tiêu là p95 ≤ 500 ms, p99 ≤ 1.000 ms và lỗi hệ thống dưới 1%. Khi viết bản chính, bổ sung trích dẫn học thuật hoặc tài liệu chính thức cho phần lý thuyết. |
| 3 | 6–8 trang | Vẽ sơ đồ ca sử dụng, kiến trúc và ERD rút gọn. Đánh dấu PostgreSQL là nơi quyết định giá, tồn và suất ưu đãi. Dùng [kiến trúc](../docs/technical/architecture.md), [mô hình dữ liệu](../docs/technical/data-model.md) và [OpenAPI](../docs/technical/api/openapi.yaml). |
| 4 | 9–11 trang | Vẽ biểu đồ tuần tự cho [kiểm tra giỏ và lấy khóa](../app/backend/internal/module/cart/checkout_quote.go), [tạo đơn](../app/backend/internal/module/order/checkout_service.go) và sơ đồ [kết thúc đơn](../app/backend/internal/module/order/lifecycle.go). Đối chiếu với [12 truy vấn kiểm tra](../app/backend/internal/verification/oracles.go). Chọn vài màn hình minh họa đúng tình huống, đưa bộ ảnh đầy đủ vào phụ lục. |
| 5 | 10–13 trang | Mỗi phép đo nêu giả thuyết, cấu hình thay đổi, yếu tố giữ nguyên, kết quả và giới hạn kết luận. Dùng [kịch bản k6](../tests/load/README.md), [cấu hình lab](../docker-compose.yaml) và [kết quả Phase 07](../docs/technical/benchmark-phase-07.md). |
| 6 | 2–3 trang | Trả lời từng câu hỏi bằng kết quả đã dẫn. Lập bảng mục tiêu, bằng chứng, mức đạt và phần còn thiếu. Đối chiếu [kế hoạch bàn giao](../docs/plans/phases/phase-08-delivery.md). |

Ở mục 4.6, chỉ ra rằng [bộ nhớ đệm Redis](../app/backend/internal/cache/catalog_cache.go) phục vụ các lượt đọc công khai. API đặt đơn vẫn kiểm tra giá và số lượng ở PostgreSQL. [Bộ giới hạn tần suất](../app/backend/internal/ratelimit/limiter.go) chia sẻ hạn mức giữa các tiến trình API. Hai cơ chế này giải thích kết quả E3 và E4 ở chương 5.

## Những kết quả đáng đưa vào chương 5

Các số dưới đây lấy từ đợt đo ngày 05–06/12/2026 trong Docker Compose. p95 là độ trễ của yêu cầu đặt đơn thành công. Một hành trình mua có nhiều yêu cầu HTTP. Cần tách số đơn tạo mới, số đơn đã thanh toán, lượt gửi lại, từ chối nghiệp vụ, HTTP 429 và lỗi hệ thống.

| Câu hỏi | Bằng chứng trong lab | Cách trình bày |
| --- | --- | --- |
| Thêm một tiến trình API có giúp giảm độ trễ? | LOAD-01, tải mục tiêu 25 lượt đặt/s. Trung vị p95 qua 3 lần đo là **180 ms** với 1 tiến trình × 10 kết nối, **403 ms** với 2 × 10 và **192 ms** với 2 × 5. | Vẽ ba cột kèm các điểm đo. Tách ảnh hưởng của số tiến trình và tổng số kết nối PostgreSQL. Ghi chú lần thứ ba của E0 bị nhiễu. |
| Khi hết suất, hệ thống có bán vượt? | LOAD-03, 300 người dùng ảo tranh 250 suất. E0 và E2 mỗi cấu hình đều tạo đúng **250 đơn**. LOAD-05 ghi nhận **0** lượt trả sai đơn khi gửi lại cùng khóa. | Ghi rõ LOAD-03 dùng một SKU mỗi lượt. Dùng kiểm thử hai giỏ ở chương 4 để chứng minh tính nguyên tử khi có nhiều SKU. |
| Khi nào Redis giúp đặt đơn nhanh hơn? | LOAD-04, 150 lượt đọc/s và 10 lượt đặt/s. Trung vị p95 qua 3 lần đo giảm từ **550 ms** ở E2 xuống **29 ms** ở E3. | Đặt biểu đồ độ trễ cạnh CPU PostgreSQL. Giải thích lợi ích khi nhiều lượt đọc trùng nhau và vì sao kết quả này chỉ áp dụng cho tải hỗn hợp đã đo. |
| Giảm độ trễ lúc quá tải có cái giá gì? | LOAD-09, tải mục tiêu 22 → 88 → 22 lượt/s. Pha quá tải của E2 có **2.292 đơn**, p95 **3.421 ms**. E4 có **728–805 đơn**, p95 **392–508 ms**. | Vẽ cả số đơn và độ trễ. E4 phục hồi nhanh nhưng nhận ít đơn hơn. Các lượt 429 xuất hiện ở giỏ và xem trước. E2 đo 1 lần, E4 đo 3 lần, k6 bỏ lượt khác nhau giữa hai cấu hình. |

### Phạm vi bằng chứng

- **Phiên bản.** Đề cương bám theo [dev tại c3b3acf](https://github.com/nguyenkhaan/scale-api-ecommerce/tree/c3b3acfe29c7ecea02a4b7d34331b46aa8b3508d) ngày 11/12/2026. Nhánh này đã có [thông báo đơn hàng](https://github.com/nguyenkhaan/scale-api-ecommerce/tree/c3b3acfe29c7ecea02a4b7d34331b46aa8b3508d/app/backend/internal/notification) và giao diện quản lý kho. Đợt đo Phase 07 diễn ra trước khi hợp nhất các thay đổi này. Giữ nguyên ký hiệu E0, E2, E3, E4 của đợt đo. E1 so sánh tác động của outbox và RabbitMQ vẫn thiếu số liệu.
- **Tính đúng.** [Đợt kiểm tra Phase 02–04](https://github.com/nguyenkhaan/scale-api-ecommerce/blob/c3b3acfe29c7ecea02a4b7d34331b46aa8b3508d/docs/technical/verification-phase-02-04.md) đạt 5/5 kịch bản trình duyệt trên cơ sở dữ liệu riêng. [Đợt kiểm tra Phase 06](https://github.com/nguyenkhaan/scale-api-ecommerce/blob/c3b3acfe29c7ecea02a4b7d34331b46aa8b3508d/docs/technical/verification-phase-06.md) đạt 7/8 trên cơ sở dữ liệu thử nghiệm chung, còn lỗi chờ phân trang kho. Kiểm tra riêng trên cơ sở dữ liệu phát triển ghi nhận 3 SKU vi phạm INV-12. Báo cáo riêng từng môi trường.
- **Đo lường.** Chỉ kết luận về bất biến ở những lần có chạy kiểm tra sau tải. Nhóm còn thiếu kết quả đo thời gian giải phóng hàng quá hạn, kịch bản k6 LOAD-06/07/08/10 và bằng chứng triển khai trên AKS. Ghi các mục này ở phần hạn chế nếu chưa bổ sung khi nộp.

## Gợi ý chia việc cho nhóm hai người

- **Bạn thứ nhất** viết chương 1, 3 và các mục 4.1, 4.4, 4.5. Chuẩn bị sơ đồ kiến trúc, dữ liệu, vòng đời đơn và ảnh giao diện.
- **Bạn thứ hai** viết chương 2, các mục 4.2, 4.3, 4.6, 4.7 và chương 5. Chuẩn bị biểu đồ tuần tự, bảng kiểm chứng và biểu đồ hiệu năng.
- **Cả nhóm** thống nhất thuật ngữ, rà số liệu, viết chương 6 rồi viết tóm tắt sau cùng.

Khung LaTeX bắt đầu từ [main.tex](main.tex). Viết từng chương trong [sections/chapters/](sections/chapters/), các phụ lục trong [sections/appendices/](sections/appendices/), đặt hình trong [figures/](figures/) và lưu nguồn trích dẫn ở [references.bib](references.bib). Xem [hướng dẫn biên dịch](README.md) để tạo PDF.
