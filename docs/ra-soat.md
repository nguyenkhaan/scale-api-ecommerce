# Rà soát lỗi và chức năng còn thiếu của ScalingAPI

**Ngày kiểm tra:** 24/12/2026. **Mã nguồn:** `22c02b3d5fcc796c5dad0f9dca48bd4804afe13b`.

Đợt này rà soát mã nguồn, chạy build/test frontend, tái hiện một hành trình trên Chrome bằng API giả lập và truy vấn chỉ đọc DB theo `DATABASE_URL` trong `app/backend/.env`. Người dùng gọi đây là DB production; tên biến kết nối không tự chứng minh môi trường đang triển khai, nên bên dưới gọi là **DB được chỉ định**. Không công bố chuỗi kết nối, email thật hoặc dữ liệu người nhận.

Đây là danh sách để xử lý tiếp, **chưa phải bản sửa ứng dụng**. “Thiếu” là chức năng hoặc bằng chứng cần bổ sung, không được tính như lỗi đã tái hiện. Upload ảnh là yêu cầu bổ sung mới của người dùng; PRD trước đó mới yêu cầu lưu URL ảnh.

## 1. Cách đọc và mức ưu tiên

| Mức | Ý nghĩa |
| --- | --- |
| 🔴 **Nghiêm trọng (Đỏ)** | Lộ dữ liệu giữa tài khoản, sai lệch sổ kho, hoặc không tương thích có thể làm hỏng luồng đặt đơn khi triển khai |
| 🟠 **Trung bình (Cam)** | Sai thông tin/hành vi, thiếu chức năng cần cho vận hành và demo, hoặc công cụ đo có thể làm sai kết luận |
| 🟡 **Bình thường – nhẹ (Vàng)** | Chất lượng hiển thị, khả năng sử dụng và độ rõ ràng; không trực tiếp làm sai tồn kho hoặc tạo đơn |

Mức độ thể hiện tác động; trạng thái bằng chứng thể hiện mức chắc chắn. **Đã tái hiện** không đồng nghĩa với đã thấy lỗi trên website production. **Xác nhận từ mã** là đường xử lý đọc được nhưng chưa chạy đủ hành trình thực tế. **Cần tái kiểm** là ghi nhận cũ chưa được xác minh lại.

## 2. Danh sách tổng hợp

| Mã | Mức | Loại | Vấn đề | Bằng chứng |
| --- | --- | --- | --- | --- |
| R01 | 🔴 Đỏ | Lỗi chức năng/quyền riêng tư | Cache giỏ hàng không tách theo tài khoản và không được dọn khi đăng xuất | Đã tái hiện Chrome với API giả lập |
| R02 | 🔴 Đỏ | Lỗi dữ liệu | 3 SKU vi phạm INV-12: tồn không khớp ledger trừ hàng đã bán | Truy vấn DB chỉ đọc |
| R03 | 🔴 Đỏ | Không tương thích triển khai | DB ở migration 14, thiếu bảng outbox/inbox mà HEAD sử dụng | Truy vấn DB và đối chiếu migration 15 |
| R04 | 🟠 Cam | Lỗi chức năng/giao diện | SKU chưa tải được tồn bị hiển thị như hết hàng trên trang quản trị sản phẩm | Mã nguồn và self-check helper |
| R05 | 🟠 Cam | Lỗi chức năng/giao diện | Giới hạn số lượng flash sale ở buy box có thể vượt giới hạn mỗi đơn của SKU | Xác nhận từ mã FE/BE |
| R06 | 🟠 Cam | Bất nhất hiển thị/cần làm rõ UX | Khối giá sale không phản ánh lựa chọn “Giá thường” trong buy box | Xác nhận từ mã |
| R07 | 🟠 Cam | Lỗi trải nghiệm/quyền riêng tư | Intent checkout lưu fingerprint chứa thông tin người nhận, dùng khóa chung và không được dọn khi logout | Xác nhận từ mã |
| R08 | 🟡 Vàng (Tùy chọn cuối G1) | Thiếu theo yêu cầu mới | Chưa upload ảnh sản phẩm/logo từ thiết bị; chỉ nhập URL (đẩy xuống cuối G1, làm nếu còn thời gian) | Xác nhận FE, BE và hạ tầng |
| R09 | 🟠 Cam | Thiếu cho bộ chạy đầy đủ | Image và Compose chưa chạy publisher/notification worker, frontend | Xác nhận cấu hình |
| R10 | 🟠 Cam | Lỗi công cụ đo | Status bất thường có thể bị đếm thành từ chối nghiệp vụ; thiếu tách created/replay; `summarize.mjs` hard-code tên project và thiếu lọc `step:order`/`dropped_iterations` | Xác nhận helper k6 và `summarize.mjs` |
| R11 | 🟠 Cam | Thiếu kiểm chứng | Chưa đo đủ expiry (DEC-15), fault và thông báo (`LOAD-06/07/08/10`); thiếu hành trình admin P1 (chốt Phương án A cho E1) | Đối chiếu kịch bản/test/tài liệu |
| R12 | 🟠 Cam | Nghi vấn cần tái kiểm | Phân trang tồn kho từng timeout ở bài E2E | Chỉ có bằng chứng lịch sử |
| R13 | 🟡 Vàng | Giới hạn giao diện | Tìm kiếm và thống kê kho chỉ tính các trang đã tải | Xác nhận từ mã, UI đã có chú thích |
| R14 | 🟡 Vàng | Thiếu đồng bộ nhận diện | Header vẫn dùng tên/logo SaleScale cố định dù quản trị sửa cửa hàng | Xác nhận từ mã |
| R15 | 🟡 Vàng | Lỗi phản hồi biểu mẫu | Thông báo lưu cửa hàng thành công không được xóa khi sửa tiếp | Xác nhận từ mã |
| R16 | 🟡 Vàng | Thiếu trạng thái điều hướng | Đường dẫn không tồn tại bị đưa về trang chủ thay vì có trang 404 | Xác nhận cấu hình route |
| R17 | 🟡 Vàng | Chất lượng tải giao diện | Bundle chính khoảng 614 kB, build có cảnh báo kích thước | Build frontend thực tế |
| R18 | 🟠 Cam | Thiếu công cụ phân tích | Chưa đo riêng thời gian transaction/chờ khóa và chưa bật `pg_stat_statements` cho `bench-postgres` | Đối chiếu metric hiện có, Compose và PERF-01/02 |
| R19 | 🟠 Cam | Thiếu cấu hình quan sát | Chưa có bộ thu/lưu chuỗi metric trong Compose | Có endpoint metric; chưa có cấu hình thu/lưu tương ứng |
| R20 | 🟠 Cam | Thiếu hỗ trợ triển khai | API chưa xử lý dừng an toàn để chờ request đang chạy | Xác nhận từ điểm khởi động API |
| R21 | 🟠 Cam | Thiếu kiểm tra tương thích | Readiness chỉ ping DB, chưa phát hiện schema không tương thích; tồn tại thư mục rỗng `cmd/schema-check` | Xác nhận từ health controller và cấu trúc repo; liên quan R03 |
| R22 | 🟠 Cam | Thiếu hạ tầng cloud | Chưa có manifest AKS, NGINX Gateway Fabric, Dockerfile frontend và runbook triển khai/dọn tài nguyên theo ADR-006 | Đối chiếu cây mã và ADR-006 |
| R23 | 🟠 Cam | Thiếu giới hạn chờ khóa/truy vấn | `lock_timeout` bị đặt lại về `DEFAULT` trước khi gọi `LockAndQuote`; thiếu `statement_timeout` ở cấu hình DB | Xác nhận từ `checkout_service.go` và `database/postgres.go` |

Không suy ra dự án còn đúng 23 lỗi. Đây là 23 mục có căn cứ trong phạm vi đã kiểm, gồm cả thiếu chức năng, giới hạn, hạng mục hạ tầng/đo lường và một nghi vấn cũ. R18–R23 là các phần chuẩn bị mã/công cụ/hạ tầng ở giai đoạn 1; việc deploy, chạy đo chính thức và thu số liệu do người thực hiện đồ án làm ở giai đoạn 2.

## 3. Các vấn đề mức Đỏ

### R01. Dữ liệu giỏ của tài khoản trước xuất hiện sau khi đổi tài khoản

**Bằng chứng:** [AuthProvider.tsx](app/frontend/src/context/AuthProvider.tsx) chỉ đổi cache `auth/me` khi login/logout. [cart.hook.ts](app/frontend/src/features/cart/cart.hook.ts) dùng khóa chung `['cart']`, không chứa user ID; QueryClient tồn tại suốt phiên SPA trong [main.tsx](app/frontend/src/main.tsx).

**Đã tái hiện:** chạy ứng dụng bằng Vite, Chrome 390×844 và toàn bộ API được giả lập. Alice mở giỏ có sản phẩm đánh dấu riêng → đăng xuất → Bob đăng nhập → mở giỏ. Khi giữ chậm response giỏ của Bob, giao diện vẫn hiện sản phẩm của Alice. Kết quả kiểm tự động: `CROSS_ACCOUNT_CART_VISIBLE = 1`, không có lỗi JavaScript của trang. [Ảnh bằng chứng](report/figures/audit/cross-account-cart.png).

**Ảnh hưởng:** người dùng sau có thể thấy dữ liệu người trước trên trình duyệt dùng chung. Cache chi tiết đơn cũng dùng khóa theo order ID, nên cần rà mọi query dữ liệu riêng tư; chưa tái hiện lộ thông tin người nhận qua chi tiết đơn. Đây là lỗi cache phía trình duyệt, chưa có bằng chứng API bỏ kiểm tra chủ sở hữu.

**Hướng sửa:** hủy request riêng tư đang chạy và loại dữ liệu riêng tư khi đổi danh tính; dùng user ID trong query key khi thích hợp. Không chỉ xóa mỗi giỏ, cũng không xóa bừa cache trong lúc request cũ còn có thể ghi trả lại. Rà cart, order detail, admin detail, inventory và dữ liệu nhận diện người dùng.

**Điều kiện đóng:** Alice → logout → Bob không thấy dữ liệu Alice, kể cả mạng chậm, 401, mất mạng hoặc request cũ trả về muộn. Test bằng dữ liệu giả lập hoặc DB test riêng.

### R02. Ledger kho còn sai ở 3 SKU

**Bằng chứng mới:** đã chạy INV-01–12 trong snapshot transaction chỉ đọc. INV-01–11 không báo vi phạm; INV-12 báo 3 SKU. Truy vấn đối chiếu theo công thức của [oracles.go](app/backend/internal/verification/oracles.go):

| SKU | `on_hand` | Tổng `inventory_adjustments.delta` | Lượng reservation `finalized` | Tồn theo ledger |
| --- | --- | --- | --- | --- |
| CART-SKU-1 | 5 | 0 | 0 | 0 |
| CART-SKU-69 | 8 | 0 | 2 | -2 |
| CART-SKU-73 | 8 | 0 | 2 | -2 |

Tên SKU gợi ý fixture test và khớp ghi nhận cũ ở [verification-phase-06.md](docs/technical/verification-phase-06.md), nhưng chưa đủ để kết luận chính xác đoạn mã nào đã làm sai dữ liệu. Không khẳng định checkout hiện tại gây ra lỗi này.

**Ảnh hưởng:** chưa thể xác nhận tính đúng đắn của DB này; truy vết biến động tồn thiếu căn cứ. Dữ liệu fixture cũng có thể làm sai số liệu báo cáo nếu bị gộp vào dữ liệu demo.

**Hướng sửa:** truy lại lịch sử fixture/seed và ledger, chốt cách phục hồi có lưu bằng chứng. Nếu là tồn ban đầu bị thiếu ledger, cần xác minh lượng tồn gốc trước khi bù; không lấy số dư hiện tại làm đáp án rồi sửa cho oracle xanh. Không tự xóa SKU hoặc đơn liên quan trên production.

**Điều kiện đóng:** xác định nguồn sai, sửa trên bản sao trước, đối chiếu inventory/reservation/ledger, rồi xử lý DB thật theo kế hoạch bảo toàn dữ liệu. INV-12 phải sạch; fixture mới không tái tạo lỗi.

### R03. DB chưa có schema thông báo mà mã nguồn hiện tại cần

**Bằng chứng mới:** `max(version_id) WHERE is_applied` trong `goose_db_version` là **14**. `to_regclass('public.outbox_events')` và `to_regclass('public.notifications')` đều trả `NULL`.

Hai bảng này được tạo trong [migration 15](app/backend/internal/migration/sql/00015_create_order_notifications.sql). [Checkout](app/backend/internal/module/order/checkout_service.go) gọi [InsertOrderStatusEvent](app/backend/internal/notification/event.go) trong transaction tạo đơn; lifecycle cũng ghi event.

**Ảnh hưởng có điều kiện:** chạy HEAD với DB/schema này sẽ thiếu bảng khi ghi outbox, làm transaction checkout không hoàn tất; inbox cũng chưa chạy được. Chưa kiểm phiên bản backend đang được triển khai thực tế, nên không kết luận website production hiện đang lỗi đặt đơn.

**Hướng sửa:** kiểm chính xác phiên bản API và schema phục vụ nó, kiểm toàn bộ migration history; thử migration còn thiếu trên bản sao DB rồi lên kế hoạch triển khai phối hợp API/worker/schema. Không chạy migration tự động lên production trong đợt rà soát này.

**Điều kiện đóng:** schema tương thích phiên bản API, chạy được tạo đơn → outbox → inbox trong môi trường nghiệm thu và xử lý kết thúc đơn bình thường.

## 4. Các vấn đề mức Cam

### R04. Không có bản ghi tồn trong dữ liệu đã tải bị coi là tồn bằng 0

[useAdminInventoriesQuery](app/frontend/src/features/catalog/catalog.hook.ts) chỉ lấy một trang `limit:100`. [AdminProductsPage](app/frontend/src/features/catalog/pages/AdminProductsPage.tsx) bỏ qua loading/error của query tồn và dùng mảng rỗng khi chưa có dữ liệu. [productStock](app/frontend/src/features/catalog/admin-products.view.ts) mặc định SKU thiếu inventory trong map là 0.

Self-check gọi trực tiếp `productStock` với SKU không có trong map xác nhận `available=0` và `inTab(..., 'out')=true`.

Vì vậy, sản phẩm ngoài 100 SKU đầu hoặc trong lúc API tồn chậm/lỗi có thể bị hiện hết hàng, lọt tab “Hết hàng” và làm sai KPI. Đây không phải bằng chứng DB thực sự hết hàng.

**Sửa:** tách “chưa biết” khỏi 0; tải đủ tồn theo tập SKU đang xem hoặc bổ sung API tổng hợp; hiển thị loading/error. **Đóng khi:** SKU ngoài trang đầu và API tồn lỗi không bị báo hết hàng giả.

### R05. Buy box cho chọn số lượng mà backend chắc chắn từ chối

Trong [ProductBuyBox](app/frontend/src/features/catalog/components/ProductBuyBox.tsx), số lượng giá thường xét `max_quantity_per_order`, nhưng nhánh sale chỉ xét `purchase_limit` và mức 99. [upsert.go](app/backend/internal/module/cart/upsert.go) vẫn áp giới hạn mỗi đơn của SKU cho cả hai nguồn giá.

**Ví dụ kiểm tra:** SKU tối đa 2 mỗi đơn, offer giới hạn 5 mỗi tài khoản → FE cho chọn 3–5 trong khi API thêm giỏ từ chối. Chưa gửi mutation này vào production.

**Sửa:** giới hạn sale bằng mức nhỏ nhất của các giới hạn liên quan; giải thích riêng hạn mức tài khoản và mỗi đơn. **Đóng khi:** cả nhánh thường/sale và trường hợp đã có hàng trong giỏ đều có thông báo nhất quán với backend.

### R06. Giá nổi bật không theo lựa chọn giá thường

[ProductPriceBlock](app/frontend/src/features/catalog/components/ProductPriceBlock.tsx) luôn hiển thị giá sale nếu `sku.current_offer` có dữ liệu. Lựa chọn “Giá thường” lại là state riêng trong buy box, không được truyền sang khối giá.

**Ảnh hưởng:** người dùng chọn giá thường nhưng khu vực giá nổi bật vẫn là giá sale. Giá trong radio và phần tạm tính của buy box vẫn theo lựa chọn, nên chưa phải tính sai tiền ở backend. Khối sale có thể là thông tin quảng bá ưu đãi có chủ đích; cần làm rõ cách trình bày thay vì mặc định đây là lỗi tính giá.

**Sửa:** đồng bộ lựa chọn nguồn giá hoặc ghi rõ khối sale chỉ là thông tin ưu đãi tham khảo. **Đóng khi:** nguồn giá, đơn giá đang chọn và preview được hiểu thống nhất.

### R07. Intent checkout lưu thông tin người nhận và không gắn tài khoản

[checkout.logic.ts](app/frontend/src/features/checkout/checkout.logic.ts) lưu `fingerprint` bằng JSON của request, trong đó có `recipient`. Khóa `salescale.checkout-intent` dùng chung cho tab; AuthProvider không dọn nó khi logout. Đây là lưu chuỗi chứa tên/điện thoại/địa chỉ, không phải chỉ lưu một mã băm.

**Ảnh hưởng:** còn dữ liệu cá nhân trong sessionStorage sau đăng xuất. Intent cũng không được phục hồi đầy đủ vào `activeAttempt` sau reload vì [checkout.hook.ts](app/frontend/src/features/checkout/checkout.hook.ts) khởi tạo ref bằng `null`; cần bổ sung hành trình reload khi mất phản hồi trước khi khẳng định khôi phục xuyên reload đã đạt. `resolveIntent()` vẫn tái dùng key cũ nếu người dùng nhập lại đúng request có cùng fingerprint; chưa có bằng chứng reload luôn tạo key mới hay tạo đơn trùng.

**Sửa:** thiết kế tối thiểu dữ liệu lưu, gắn tài khoản, dọn khi logout và phục hồi yêu cầu chưa rõ kết quả một cách có chủ đích. Không xóa intent tùy tiện giữa một lần retry đang thuộc cùng tài khoản. **Đóng khi:** test mất phản hồi → reload/đăng nhập lại không tạo đơn trùng và không để thông tin người nhận của tài khoản trước trong storage sau logout.

### R08. Thiếu upload ảnh từ thiết bị (Tùy chọn cuối Giai đoạn 1)

[ProductImagePanel](app/frontend/src/features/catalog/components/ProductImagePanel.tsx) chỉ có input URL và preview. [StorePage](app/frontend/src/features/admin-p1/StorePage.tsx) chỉ nhập URL logo. Backend catalog hiện kiểm tra URL; chưa có endpoint upload, object storage hoặc service MinIO trong Compose.

**Phân loại:** yêu cầu bổ sung ngoài PRD gốc, **xếp cuối Giai đoạn 1 (tùy chọn, làm sau khi xong toàn bộ đường găng đo lường, kiểm chứng và AKS nếu còn thời gian)** để không làm chậm tiến độ báo cáo Scaling API. Placeholder ở [ProductImage](app/frontend/src/components/common/ProductImage.tsx) là fallback hợp lệ khi chưa có ảnh/ảnh lỗi; vẫn cần giữ fallback sau khi thêm upload. DB được chỉ định hiện có **3/16 sản phẩm** để trống URL ảnh; chưa kiểm khả năng tải các URL còn lại.

Xem thiết kế công việc ở mục 6. Không xem trường nhập URL hiện tại là tính năng upload đã có.

### R09. Thiếu cách chạy toàn bộ chuỗi thông báo trong bộ container

[Dockerfile backend](app/backend/Dockerfile) chưa build `outbox-publisher` và `notification-worker`. [Compose](docker-compose.yaml) chưa khai báo hai service này, cũng chưa có frontend. Vì thế lab hiện tại không tự cung cấp bản demo đầy đủ, dù mã worker đã tồn tại.

**Bổ sung:** hai binary/service, cấu hình RabbitMQ và listener metric nội bộ, cách phục vụ frontend qua gateway, hướng dẫn khởi động/migration/seed đúng môi trường. **Đóng khi:** dựng sạch theo runbook, đặt đơn nhận inbox; broker lỗi không chặn checkout và khôi phục gửi bù. Không gọi lỗi này là chưa viết chức năng thông báo.

### R10. Công cụ đo còn có thể phân loại sai kết quả

[checkout.js](tests/load/lib/checkout.js) gom status ngoài các nhánh nhận diện vào `business_rejection`; 401/403/404 có thể lẫn từ chối nghiệp vụ. `orders_placed` tăng **một lần sau vòng retry** nếu kết quả cuối 201, chưa phân biệt created/replayed. Lỗi giỏ/preview cũng được ghi vào metric checkout với tag `step`, nên phải lọc đúng bước khi tổng hợp.

[run-bench.sh](tests/load/run-bench.sh) và [summarize.mjs](tests/load/summarize.mjs) đều lọc stats theo chuỗi tên project cố định `scale-api-ecommerce`; `run-bench.sh` không làm toàn bộ script thất bại khi oracle lỗi. `summarize.mjs` chưa lọc `step:order`, chưa xuất `dropped_iterations` và chưa tính trung vị/min–max trên nhiều lần chạy để tạo bảng/biểu đồ Chương 5. LOAD-01/02 gộp ramp vào summary; LOAD-04 chưa tách warm-up. Metadata cần gắn từng run và summary cần xuất rõ dropped iterations.

**Sửa:** phân loại status/mã lỗi dự kiến, tách replay, đối chiếu đơn duy nhất ở DB, đánh dấu run không hợp lệ, nâng cấp `summarize.mjs` lọc đúng `step:order` + tổng hợp trung vị/min–max và chỉ tổng hợp tập hợp lệ. **Đóng khi:** smoke run có bằng chứng đầy đủ, test status ngoài dự kiến bị phát hiện, không nhầm request/s với đơn mới/s.

### R11. Thiếu kiểm chứng các luồng quan trọng

Đối chiếu [tests/load](tests/load/README.md), [Phase 07](docs/plans/phases/phase-07-performance.md) và [Phase 06](docs/technical/verification-phase-06.md):

- Chưa có workload k6 LOAD-06/07/08/10 cho payment, tranh chấp lifecycle, restart/phụ thuộc lỗi và queue chậm.
- Chưa có phép đo chứng minh DEC-15. Histogram expiry hiện lấy giá trị lớn nhất mỗi chu kỳ, không phải từng reservation.
- **Quyết định đã chốt cho E1 (Phương án A):** dùng HEAD (đã có outbox) làm mốc đo mới và đo riêng `LOAD-10` để xác định độ trễ giao thông báo (`OPEN-03`), backlog outbox/queue và khả năng gửi bù khi RabbitMQ gián đoạn; ghi nhận rõ thiếu đối chứng ghi thông báo trực tiếp đồng bộ `E1` vào mục hạn chế của báo cáo thay vì xây thêm nhánh đồng bộ.
- Chưa thấy bài trình duyệt riêng cho quản trị cửa hàng/danh mục/đơn/đối soát.
- Kết quả gốc `tests/load/results/` không có trong checkout này; cần đồng bộ mã truy vết (xử lý trùng mã `BR-46`–`BR-49` trong [PRD](docs/product/prd.md)).

**Bổ sung:** bộ bằng chứng tối thiểu cho các yêu cầu đã chốt, không thay toàn bộ integration test hiện có bằng k6. **Đóng khi:** các kết luận trong báo cáo có test/run ID và artifact, phần thiếu đối chứng E1 được ghi rõ ở hạn chế. Đây là thiếu bằng chứng, chưa chứng minh các chức năng tương ứng đang sai.

### R12. Phân trang kho cần tái hiện lại

[verification-phase-06.md](docs/technical/verification-phase-06.md) ghi bài cursor pagination trong [inventory.spec.ts](app/frontend/e2e/inventory.spec.ts) từng timeout vì không thấy “Tải thêm”. Chưa chạy lại bài này trong đợt hiện tại vì bài test tạo sản phẩm và điều chỉnh kho.

**Việc tiếp theo:** chạy trên DB test riêng có fixture cố định, kiểm response cursor, thứ tự SKU và vòng lặp tải trang. Không kết luận nguyên nhân là backend trước khi bắt được response. **Đóng khi:** tái hiện và sửa đúng nguyên nhân, hoặc có bằng chứng lỗi chỉ đến từ dữ liệu/cách viết test.

### R18. Thiếu đo chi tiết transaction, truy vấn và chờ khóa

Hiện có [latency HTTP](app/backend/internal/httpserver/middleware/metrics.go), [bộ đếm kết quả checkout](app/backend/internal/module/order/checkout_metrics.go) và [DB pool stats](app/backend/internal/metrics/server.go). Những metric này chưa tách riêng thời gian transaction và chờ khóa, cũng chưa cung cấp số truy vấn/request và kế hoạch thực thi cần cho PERF-01/02. Ngoài ra, `bench-postgres` trong [docker-compose.yaml](docker-compose.yaml) chưa bật `-c shared_preload_libraries=pg_stat_statements`. Không nên suy nguyên nhân chính xác chỉ từ p95 và CPU DB.

**Giai đoạn 1 — coding agent:** bổ sung phép đo transaction/chờ khóa cần thiết; bật `pg_stat_statements` cho `bench-postgres` và chuẩn bị truy vấn/script thu thống kê truy vấn, pool và khóa (để kiểm chứng các giả thuyết như tra session mỗi request, vòng lặp `INSERT`/`UPDATE` từng dòng ở `createOrderSnapshots`/`reserveQuote`, và đọc lại `getOwnedOrder`). Ghi rõ đơn vị, cửa sổ lấy mẫu và giới hạn phép đo; không dùng user/order ID làm metric label, không log thông tin người nhận. Không mặc định thêm profiling Go nếu chưa có dấu hiệu điểm nghẽn ở Go.

**Điều kiện bàn giao:** test hoặc kiểm tra ngắn xác nhận metric/script và `pg_stat_statements` hoạt động trong lab riêng; có hướng dẫn thu và đọc kết quả. **Giai đoạn 2 — người thực hiện đồ án:** chạy tải, thu dữ liệu và dùng kết quả để xác định điểm nghẽn. Chưa được gọi là đã có kết luận tối ưu chỉ vì đã thêm metric.

### R19. Thiếu bộ thu và lưu metric theo thời gian

API và worker đã xuất metric, nhưng [Compose](docker-compose.yaml) chưa khai báo bộ thu/lưu chuỗi metric. Script lấy CPU/RAM container không thay thế lịch sử latency, pool wait, cache hay backlog trong từng pha tải.

**Giai đoạn 1 — coding agent:** chuẩn bị cấu hình thu/lưu metric, chẳng hạn Prometheus, và các truy vấn/biểu đồ tối thiểu cho API, pool, cache, limiter, expiry và thông báo. Tận dụng metric đang có; dashboard chỉ cần phục vụ câu hỏi thực nghiệm, không xây trang quản trị giám sát mới. Listener metric và công cụ quan sát phải ở mạng nội bộ.

**Điều kiện bàn giao:** kiểm tra ngắn trong lab thấy được mẫu metric và có hướng dẫn lưu/xuất dữ liệu gắn với run ID. **Giai đoạn 2 — người thực hiện đồ án:** khởi động bộ quan sát trên môi trường đo, chạy thí nghiệm, lưu và xuất số liệu. Không coi cấu hình đã viết là bằng chứng metric đã được thu trên môi trường triển khai thật.

### R20. Thiếu graceful shutdown cho tiến trình API

[cmd/api/main.go](app/backend/cmd/api/main.go) hiện gọi `router.Run(...)`, chưa có xử lý SIGTERM và chờ request đang chạy hoàn tất bằng `http.Server.Shutdown`. Các worker có xử lý signal riêng; mục này nói về API, không kết luận toàn hệ thống chưa xử lý shutdown.

**Giai đoạn 1 — coding agent:** dùng HTTP server có thời hạn dừng hữu hạn, ngừng nhận tải mới theo cơ chế triển khai và chờ request đang chạy trước khi đóng tài nguyên. Giữ nguyên transaction và idempotency; không bảo đảm mọi request hoàn tất nếu đã vượt thời hạn dừng.

**Điều kiện bàn giao:** test cục bộ xác nhận request đang chạy có cơ hội hoàn tất, tiến trình thoát trong thời hạn và không mở nhận tải mới khi đang dừng. **Giai đoạn 2 — người thực hiện đồ án:** thử restart/deploy dưới tải, ghi lỗi/mất phản hồi, retry và oracle sau thử nghiệm. Hiện chưa có bằng chứng việc thiếu graceful shutdown đã làm mất đơn đã commit.

### R21. Thiếu kiểm tra schema tương thích trước khi nhận tải

[Health controller](app/backend/internal/module/health/controller.go) chỉ ping DB trong readiness. Một DB kết nối được nhưng thiếu bảng như R03 vẫn có thể được báo sẵn sàng. Đồng thời trong cây mã đang có thư mục rỗng `app/backend/cmd/schema-check/`. Đây là phần kiểm tra phòng ngừa còn thiếu; R03 là tình trạng schema cụ thể đã phát hiện, nên không tính hai mục thành hai sự cố production độc lập.

**Giai đoạn 1 — coding agent:** bổ sung kiểm tra tương thích schema khi khởi động hoặc trước khi readiness thành công; triển khai lệnh kiểm tra ở `cmd/schema-check` (hoặc dọn bỏ nếu tích hợp trực tiếp vào `api` để tránh thư mục rỗng). Công bố điều kiện tương thích theo phiên bản API, không chỉ ping DB và không mặc định đòi schema bằng đúng phiên bản mới nhất. Kiểm tra không tự chạy migration lên production; liveness tiếp tục phản ánh tiến trình còn sống.

**Điều kiện bàn giao:** test schema tương thích và schema thiếu migration cần thiết; cấu hình sai phải bị phát hiện trước khi nhận tải nghiệp vụ. **Giai đoạn 2 — người thực hiện đồ án:** áp dụng quy trình migration/deploy đã chuẩn bị, xác nhận readiness và luồng đặt đơn trên môi trường mục tiêu.

### R22. Thiếu cấu hình triển khai AKS và Dockerfile frontend

[ADR-006](docs/decisions/006-aks-cloud-target.md) xác định AKS là cloud target với NGINX Gateway Fabric đứng sau Azure Standard Load Balancer, cùng API pods, expiry worker, outbox publisher và notification worker. Hiện trong cây mã chưa có manifest Kubernetes/AKS và chưa có Dockerfile cho frontend React/Vite.

**Giai đoạn 1 — coding agent:** bổ sung Dockerfile frontend (build static + phục vụ qua NGINX), bộ manifest Kubernetes/AKS (Deployment cho API nhiều replica, 3 worker, frontend; Service/NGINX Gateway Fabric hoặc Ingress; ConfigMap/Secret mẫu không chứa bí mật thật; Job chạy migration; probes gắn với `/api/health/liveness` và `/api/health/ready` và graceful shutdown) cùng runbook tạo, kiểm tra HTTPS/cookie/CSRF và dọn tài nguyên. Không thêm HPA, service mesh hay HA database ngoài phạm vi ADR-006.

**Điều kiện bàn giao:** kiểm tra cú pháp manifest và build image cục bộ đạt; runbook ghi rõ cấu hình pool DB tổng trên mọi pod/worker và bước dọn tài nguyên để kiểm soát chi phí. **Giai đoạn 2 — người thực hiện đồ án:** chọn tài nguyên trên Azure, triển khai lên AKS, chạy kiểm tra demo/đo cloud riêng và dọn tài nguyên sau khi thu bằng chứng.

### R23. `lock_timeout` bị đặt lại về `DEFAULT` trước khi khóa tồn kho và thiếu `statement_timeout`

Trong [checkout_service.go](app/backend/internal/module/order/checkout_service.go), dòng 61 đặt `SET LOCAL lock_timeout = '2s'` cho lệnh chèn `idempotency_records`, nhưng dòng 75 đặt lại `SET LOCAL lock_timeout = DEFAULT` ngay trước khi gọi `cart.LockAndQuote`. Khi tải dồn vào SKU nóng (`LOAD-02`), giao dịch chờ khóa tồn kho/quota không có `lock_timeout` riêng mà chờ tới timeout 30 giây của NGINX, làm giữ kết nối DB kéo dài và dễ cạn pool. Ngoài ra, [database/postgres.go](app/backend/internal/database/postgres.go) chưa đặt `statement_timeout` mặc định.

**Giai đoạn 1 — coding agent:** thiết lập và cho phép cấu hình `lock_timeout` và `statement_timeout` hữu hạn cho giao dịch checkout (phân biệt rõ mã lỗi `55P03` ở bước idempotency với timeout khóa ở bước giữ hàng để không trả nhầm `IDEMPOTENCY_IN_PROGRESS` thành lỗi khóa tồn kho); kiểm tra rõ hành vi trả lỗi, rollback sạch và bảo toàn bất biến khi vượt timeout khóa.

**Điều kiện bàn giao:** test mô phỏng giữ khóa kéo dài xác nhận checkout fail-fast đúng mã lỗi, không giữ hàng nửa vời và không làm treo pool. **Giai đoạn 2 — người thực hiện đồ án:** đo `LOAD-02` và ghi nhận số lượng timeout khóa/độ trễ p95/p99 trong báo cáo PERF-01/03.

## 5. Các vấn đề mức Vàng

### R13. Tìm kho và KPI chỉ bao phủ dữ liệu đã tải

[InventoryPage](app/frontend/src/features/inventory/InventoryPage.tsx) lọc/tính tổng trên các trang đã tải; UI đã nói rõ điều này và có comment shortcut. Người dùng vẫn phải tải nhiều trang mới tìm được SKU ở cuối danh sách. Trang sản phẩm quản trị cũng tìm cục bộ trên các trang sản phẩm đã tải.

**Loại:** giới hạn đã biết, chưa phải lỗi API. **Bổ sung khi cần dùng với danh mục lớn:** tìm kiếm/lọc ở server và phân biệt tổng toàn kho với tổng đang xem. Test SKU nằm ngoài trang đầu. Không gộp với lỗi R04: R04 biến dữ liệu chưa biết thành 0, còn mục này nói về phạm vi tìm kiếm.

### R14. Header chưa dùng nhận diện cửa hàng đã cấu hình

[Logo](app/frontend/src/components/layout/Logo.tsx) ghi cố định SaleScale, trong khi [SiteFooter](app/frontend/src/components/layout/SiteFooter.tsx) đọc tên/logo cửa hàng từ API.

**Bổ sung:** dùng cấu hình cửa hàng nhất quán ở header/footer, giữ SaleScale làm tên nền tảng hoặc fallback. Logo lỗi cần fallback phù hợp. **Đóng khi:** đổi tên/logo ở admin phản ánh trên giao diện khách mà không phải sửa source.

### R15. Thông báo “Đã lưu” còn hiện sau khi sửa biểu mẫu

`StoreForm.change()` trong [StorePage](app/frontend/src/features/admin-p1/StorePage.tsx) đổi state nhưng không reset trạng thái mutation. Sau lưu thành công rồi sửa tiếp, `mutation.isSuccess` vẫn đúng và thông báo “Đã lưu thông tin cửa hàng” có thể gây hiểu nhầm bản sửa mới đã được lưu.

**Sửa:** reset thông báo khi form thay đổi hoặc biểu thị rõ thay đổi chưa lưu. **Đóng khi:** kiểm chuỗi lưu → sửa → chưa gửi lại không còn trạng thái thành công gây hiểu nhầm.

### R16. Chưa có trang không tìm thấy cho URL sai

[AppRoute](app/frontend/src/routes/AppRoute.tsx) dùng `Navigate to="/"` cho mọi đường dẫn lạ. Người dùng mở link sai bị đưa về trang chủ mà không biết lý do.

**Bổ sung:** trang 404 nhẹ với đường về danh sách/trang chủ, giữ phản hồi riêng cho sản phẩm/đơn không tồn tại. **Đóng khi:** URL sai có thông báo rõ và điều hướng bằng bàn phím.

### R17. Bundle chính còn lớn

Build mới thành công nhưng tạo bundle JS chính khoảng **614,35 kB**, gzip **180,50 kB**, có cảnh báo vượt 500 kB. [AppRoute](app/frontend/src/routes/AppRoute.tsx) import trực tiếp cả màn hình khách, admin và simulator.

**Ảnh hưởng:** có thể tăng thời gian tải đầu trên mạng yếu; chưa đo thời gian tải thực tế nên không kết luận UI đang chậm bao nhiêu. **Hướng xử lý:** cân nhắc lazy load nhóm admin/simulator bằng khả năng sẵn có của React; kiểm chunk và điều hướng sau thay đổi. Không thêm thư viện chỉ để xử lý cảnh báo.

## 6. Phần upload ảnh cần bổ sung

### Phạm vi tối thiểu

Một ảnh chính cho sản phẩm và một logo cửa hàng, tương thích các trường `image_url`/`logo_url` đang dùng. Cho chọn file từ thiết bị, xem trước, upload, đổi/bỏ ảnh và báo lỗi. Chưa cần album nhiều ảnh, crop hay trình quản lý tài nguyên chung.

**Phương án đề xuất để triển khai tiếp:** API Go nhận upload có xác thực quản trị và CSRF, kiểm tra file rồi ghi vào object storage tương thích S3. Có thể dùng MinIO cho lab Compose; provider cloud cần chốt theo môi trường vận hành, không bắt buộc triển khai MinIO trên AKS chỉ vì lab dùng nó. Không ghi ảnh vào filesystem tạm của API vì nhiều replica sẽ không cùng thấy ảnh và restart có thể làm mất file.

Quy trình: chọn file → preview tạm → gửi API upload → server kiểm tra và lưu object → trả định danh/URL ổn định → form lưu tham chiếu vào sản phẩm/cửa hàng → giao diện khách dùng tham chiếu đó. Preview cục bộ chưa được xem là đã lưu thành công.

### Điều kiện bắt buộc

- Chỉ admin được upload; không đưa secret S3 xuống trình duyệt. Bucket không cho ghi công khai; endpoint quản trị storage không mở ra Internet.
- Đề xuất ban đầu: JPEG/PNG/WebP, tối đa 5 MiB; đây là giới hạn cần chốt trong contract, chưa phải giới hạn hiện có. Kiểm MIME từ nội dung, kích thước byte và kích thước ảnh giải mã; không tin extension hoặc Content-Type do client khai. Bản tối thiểu chưa nhận SVG/HTML.
- Object key do server tạo, không ghép đường dẫn từ tên file; tên không chứa thông tin người dùng. Lưu endpoint/bucket/credential bằng biến môi trường và không đưa vào log.
- URL ảnh để hiển thị phải sống đủ lâu và truy cập được từ trình duyệt; không lưu presigned URL sắp hết hạn như URL ảnh vĩnh viễn. HTTPS và cấu hình truy cập ảnh phải phù hợp gateway.
- Storage lỗi phải báo lỗi, cho thử lại; không ghi tham chiếu ảnh không tồn tại. Upload lỗi hoặc đổi ảnh lỗi vẫn giữ ảnh cũ.
- Không xóa object cũ ngay trước khi DB xác nhận ảnh mới. Có quy tắc dọn upload bỏ dở; không xóa ảnh đang được bản ghi khác sử dụng.
- Upload không nằm trong transaction checkout, không ảnh hưởng giữ hàng hoặc thay đổi quyền quyết định giá/tồn.
- Input file có label, thao tác được bằng bàn phím; thông báo đang upload/thành công/lỗi rõ; thay/bỏ ảnh có tên truy cập được. Giữ placeholder cho trường hợp không có ảnh hoặc ảnh không tải được.

### Những nơi thay đổi phải đi cùng nhau

| Lớp | Phần cần cập nhật |
| --- | --- |
| Đặc tả | PRD ghi yêu cầu mới; traceability, OpenAPI upload và lỗi 401/403/413/415/422/503 theo thiết kế thống nhất |
| Backend | Route/controller upload, kiểm tra ảnh, adapter storage tối thiểu, config; tái dùng auth/CSRF/error chuẩn |
| Dữ liệu | Quyết định lưu URL ổn định hay object key; chỉ thêm migration nếu cần metadata/quan hệ, không mặc định tạo nhiều bảng |
| Frontend | ProductImagePanel, ProductForm/useProductSave và StorePage; API client/type; trạng thái upload và lỗi theo trường |
| Hiển thị | Thẻ/chi tiết sản phẩm, giỏ, lịch sử đơn, flash sale và logo; rà mọi nơi dùng ảnh hiện tại |
| Hạ tầng | Storage trong Compose, volume/policy/config phù hợp, gateway ảnh, cách backup và cấu hình môi trường cloud |
| Kiểm thử | Admin upload thành công; khách/thiếu CSRF bị từ chối; file giả/quá lớn/hỏng; storage lỗi; đổi/bỏ ảnh; ảnh còn sau restart và giữa 2 API instance |

**Điều kiện nghiệm thu:** admin tạo/sửa sản phẩm bằng ảnh trên máy, khách xem được ảnh ở các màn hình liên quan, ảnh không mất sau restart và không có đường ghi storage công khai. Chưa triển khai upload trong lần lập danh sách này.

## 7. Thứ tự vá lỗi và theo dõi tiến độ

Danh sách dưới đây quy định **thứ tự thực hiện cụ thể cho từng mã mục `R01`–`R23`**, sắp xếp theo phụ thuộc kỹ thuật và độ ưu tiên đầu ra (thống nhất 4 chặng với [RA_SOAT_VA_KE_HOACH_HOAN_THIEN.md](report/RA_SOAT_VA_KE_HOACH_HOAN_THIEN.md)). Thực hiện tuần tự từng bước, kiểm chứng đạt điều kiện đóng rồi mới chuyển sang bước tiếp theo.

### Phần A — Đường găng bắt buộc (bước 1 → 14)

| Thứ tự | Chặng | Mã lỗi | Nội dung vá / triển khai chính | Phạm vi tệp / lớp tác động | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| 1 | Chặng 1 | **R01** 🔴 | Hủy query riêng tư đang chạy và dọn sạch cache React Query khi đổi tài khoản / logout / 401; gắn user ID vào query key riêng tư | `AuthProvider.tsx`, `cart.hook.ts`, các hook đơn hàng/admin/inventory + unit/UI test | `[x]` Đã vá |
| 2 | Chặng 1 | **R07** 🟠 | Tối thiểu hóa dữ liệu `checkout-intent` (không lưu PII người nhận thô), gắn theo tài khoản, dọn khi logout và kiểm thử phục hồi sau reload | `checkout.logic.ts`, `checkout.hook.ts`, `AuthProvider.tsx` + test | `[x]` Đã vá |
| 3 | Chặng 1 | **R02, R03** 🔴 | Điều tra nguồn sai `INV-12` (3 SKU fixture), kiểm thử migration 15 và lập kịch bản/hướng dẫn phục hồi trên bản sao/DB lab sạch *(không sửa trực tiếp DB production)*; đồng thời chỉnh mã trùng `BR-46`–`BR-49` trong PRD (`G1-01`) | `docs/product/prd.md`, tài liệu truy vết, script/runbook phục hồi DB | `[x]` Đã vá (code & runbook; áp dụng DB thật ở G2) |
| 4 | Chặng 1 | **R12** 🟠 | Tái hiện lỗi timeout phân trang tồn kho trên DB test riêng có dữ liệu cố định, sửa đúng nguyên nhân và chạy lại cổng kiểm thử BE/FE (`TEST-01`–`29`) | `app/frontend/e2e/inventory.spec.ts`, API/UI tồn kho liên quan | `[x]` Đã vá (sửa race condition vòng lặp E2E; chạy lại trên DB test riêng ở G2) |
| 5 | Chặng 2 | **R23** 🟠 | Giữ `lock_timeout` hữu hạn qua bước `cart.LockAndQuote` (phân biệt `55P03` idempotency với khóa tồn kho) và cấu hình `statement_timeout` mặc định | `checkout_service.go`, `database/postgres.go` + test tranh chấp khóa | `[x]` Đã vá |
| 6 | Chặng 2 | **R20** 🟠 | Chuyển API sang `http.Server` có xử lý `SIGINT`/`SIGTERM` và `Shutdown` với thời hạn hữu hạn, đóng DB/tài nguyên sau khi hoàn tất request đang chạy | `app/backend/cmd/api/main.go` + test graceful shutdown | `[x]` Đã vá |
| 7 | Chặng 2 | **R21** 🟠 | Bổ sung kiểm tra tương thích schema (theo phiên bản migration tối thiểu API cần) ở startup/readiness; triển khai hoặc dọn thư mục rỗng `cmd/schema-check/` | `health/controller.go`, `internal/migration/`, `cmd/schema-check/` + test | `[x]` Đã vá |
| 8 | Chặng 2 | **R09** 🟠 | Build thêm `outbox-publisher`, `notification-worker` trong `Dockerfile` BE; tạo `Dockerfile` FE; nối đủ dịch vụ và NGINX trong `docker-compose.yaml` | `app/backend/Dockerfile`, `app/frontend/Dockerfile`, `docker-compose.yaml`, cấu hình NGINX | `[x]` Đã vá |
| 9 | Chặng 2 | **R19** 🟠 | Thêm cấu hình Prometheus thu/lưu chuỗi metric nội bộ trong Compose; bật `shared_preload_libraries=pg_stat_statements` cho `bench-postgres` | `docker-compose.yaml`, cấu hình Prometheus + hướng dẫn xuất số liệu | `[x]` Đã vá |
| 10 | Chặng 2 | **R22** 🟠 | Chuẩn bị manifest Kubernetes/AKS (API nhiều replica, 3 worker, FE, NGINX Gateway Fabric/Ingress, ConfigMap/Secret mẫu, migration Job, probes) và runbook tạo/kiểm/dọn tài nguyên | Thư mục manifest AKS, tài liệu runbook theo `ADR-006` | `[x]` Đã vá |
| 11 | Chặng 3 | **R18** 🟠 | Bổ sung metric đo riêng thời gian transaction/chờ khóa checkout và bộ truy vấn/script thu `pg_stat_statements`, lock wait, DB pool stats (kiểm chứng giả thuyết `G1-06`) | `order/checkout_metrics.go`, `checkout_service.go`, script SQL/thu thống kê lab | `[x]` Đã vá |
| 12 | Chặng 3 | **R10** 🟠 | Sửa phân loại status/mã lỗi, tách created/replayed, lọc `step:order`, bỏ regex cứng `scale-api-ecommerce`, xuất `dropped_iterations`, manifest từng run, xử lý exit code oracle và nâng cấp `summarize.mjs` (trung vị/min–max) | `tests/load/lib/checkout.js`, `summary.js`, `run-bench.sh`, `summarize.mjs`, các kịch bản k6 | `[x]` Đã vá |
| 13 | Chặng 3 | **R11** 🟠 | Bổ sung phép đo `DEC-15` (từng reservation theo `expires_at`/`released_at`), các kịch bản k6 `LOAD-06/07/08/10` (chốt Phương án A cho E1), hành trình E2E admin P1 và smoke test kiểm đủ artifact | `tests/load/load-06..10*.js`, script đối chiếu expiry, E2E admin P1 | `[x]` Đã vá (kịch bản & công cụ; chạy đo chính thức ở G2) |
| 14 | Chặng 4 | **R04 → R05 → R06** 🟠 | Sửa 3 lỗi hiển thị quan trọng cho demo: tách trạng thái chưa tải tồn khỏi 0 (`R04`), đồng bộ giới hạn mua flash sale với `max_quantity_per_order` (`R05`), đồng bộ/làm rõ khối giá khi chọn “Giá thường” (`R06`) | `AdminProductsPage.tsx`, `admin-products.view.ts`, `ProductBuyBox.tsx`, `ProductPriceBlock.tsx` + test | `[x]` Đã vá |

### Phần B — Hạng mục tùy chọn cuối danh sách (bước 15 → 16, chỉ làm sau khi xong bước 1 → 14 nếu còn thời gian)

| Thứ tự | Chặng | Mã lỗi | Nội dung vá / bổ sung | Phạm vi tệp / lớp tác động | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| 15 | Chặng 4 (Tùy chọn) | **R14 → R15 → R16 → R17 → R13** 🟡 | Hoàn thiện UX nhẹ: đồng bộ tên/logo cửa hàng ở header (`R14`), reset thông báo “Đã lưu” khi sửa form (`R15`), trang 404 (`R16`), lazy-load tách bundle FE (`R17`), lọc/tìm kho phía server (`R13`) | `Logo.tsx`, `StorePage.tsx`, `AppRoute.tsx`, `InventoryPage.tsx` + API lọc kho (nếu làm `R13`) | `[x]` Đã vá |
| 16 | Chặng 4 (Tùy chọn) | **R08** 🟡 | Triển khai upload ảnh sản phẩm/logo từ thiết bị + object storage tương thích S3 (MinIO ở lab) theo thiết kế mục 6 | PRD, OpenAPI, BE upload/storage, FE `ProductImagePanel`/`StorePage`, Compose + test | `[x]` Đã vá |

Mỗi bước vá đi kèm build, test và kiểm tra ngắn trên môi trường riêng để xác nhận phần triển khai hoạt động. Với R02/R03, chỉ chuẩn bị cách phục hồi/migration và kiểm trên bản sao hoặc lab; không chỉnh trực tiếp DB production. Kế hoạch deploy, chạy đo chính thức và viết báo cáo được theo dõi riêng tại [RA_SOAT_VA_KE_HOACH_HOAN_THIEN.md](report/RA_SOAT_VA_KE_HOACH_HOAN_THIEN.md).

## 8. Những gì đã kiểm và chưa kiểm

### Kết quả kiểm tra thực tế trong đợt này

| Kiểm tra | Kết quả |
| --- | --- |
| `bun run build` tại `app/frontend/` | Đạt; có cảnh báo bundle nêu ở R17 |
| `bun run test` | 267 đạt, 0 lỗi, 46 file; không phải test trình duyệt API thật |
| Chrome headless, 390×844, API giả lập | Tái hiện R01; hành trình được kiểm không có JS page error, chiều rộng trang 390/390 px nên không thấy tràn ngang ở hành trình đó |
| DB: transaction `READ ONLY`, `REPEATABLE READ`, timeout truy vấn 10 giây | Xác nhận `transaction_read_only=on`; chỉ SELECT và thiết lập transaction, kết thúc bằng rollback |
| INV-01–12 trong DB được chỉ định | 11 bất biến không báo vi phạm, INV-12 có 3 SKU; đây là trạng thái snapshot, không phải kiểm chứng toàn bộ concurrency |
| Thống kê DB | 16 sản phẩm, 3 thiếu URL ảnh; 0 đơn pending quá hạn ở snapshot; migration áp dụng cao nhất 14; thiếu hai bảng migration 15 trong schema public |

Không chạy seed/migration, không tạo đơn/tài khoản, không chỉnh tồn trên production. Không chạy suite integration/E2E hiện có vào DB này vì các bài đó ghi dữ liệu; fault test còn có thể dừng RabbitMQ. Chưa kiểm trực quan mọi màn hình desktop/mobile, URL ảnh bên ngoài, dịch vụ thật đang deploy, tải cao, AKS hoặc upload thực tế. Không suy ra “UI không có lỗi” từ một hành trình mock thành công.

Build/test đạt không loại trừ những lỗi hành vi ở trên. Danh sách này cần được cập nhật khi từng lỗi có kết quả sửa và kiểm lại; các mục từ mã hoặc lịch sử vẫn giữ nhãn mức bằng chứng tương ứng.

### Review sau khi soạn

Một subagent đã đối chiếu nội dung với mã nguồn và kiểm các liên kết, không chạy mutation hoặc truy cập DB trong vai trò reviewer. Đã chỉnh R06 thành bất nhất hiển thị cần làm rõ UX, và R07 để phân biệt việc lưu thông tin người nhận đã xác nhận với khả năng phục hồi sau reload còn cần kiểm chứng. Các liên kết nội bộ đã được kiểm tra tồn tại; văn bản được rà bằng kỹ năng `viet-humanize` và đọc lại theo ngữ cảnh kỹ thuật.

Ghi chú cập nhật: lượt review trên áp dụng cho R01–R17; R18–R23 và bảng thứ tự vá lỗi (bước 1 → 16) được bổ sung và đồng bộ với [RA_SOAT_VA_KE_HOACH_HOAN_THIEN.md](report/RA_SOAT_VA_KE_HOACH_HOAN_THIEN.md) ngày 24/12/2026. Tài liệu này chỉ tập trung theo dõi danh sách và tiến độ vá lỗi; kế hoạch deploy, đo đạc và viết báo cáo nằm ở file kế hoạch riêng.
