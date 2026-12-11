# Kết quả đo Phase 07: E0, E2, E3, E4

Đo ngày 05–06/12/2026 trên nhánh `feat/phase-07-performance` (gốc `dev` @ `9f60abc`). Cách chạy lại: [tests/load/README.md](../../tests/load/README.md). Số liệu thô nằm trong `tests/load/results/` (không commit); các bảng dưới đây sinh bằng `node tests/load/summarize.mjs`.

Kết luận chỉ đúng trong lab đã mô tả. Không dùng các con số này để hứa năng lực trên AKS.

## Môi trường

| Thành phần | Cấu hình |
|---|---|
| Máy | Docker Desktop 28.5.1 trên Windows 11, 18 CPU, 8 GB RAM cho Docker |
| PostgreSQL | 17-alpine, 2 CPU, 1 GB, `max_connections=200`, `shared_buffers=256MB` |
| API | Image từ `app/backend/Dockerfile`, `GIN_MODE=release`, mỗi instance 1 CPU, 512 MB |
| Pool DB | 10 kết nối mỗi instance (mặc định) hoặc 5 (ghi rõ `pool5`) |
| Gateway | NGINX 1.27, round robin, keep-alive upstream |
| Redis | 7.4, 0.5 CPU, không persist (E3/E4) |
| Load generator | k6 1.3.0, 4 CPU, **chạy trên cùng máy** với hệ thống được đo |
| Dữ liệu | `bench-seed`: 1 000 khách, 100 sản phẩm × 2 SKU (tồn 1 000 000), sale 5 SKU × 50 suất |

Mỗi lần chạy: xóa schema, migrate, seed, xóa Redis, khởi động API, warm-up 30 s, đo 2 phút (LOAD-01/02/04), rồi chạy `verify-invariants`. Một lần lặp LOAD-01 gồm 1–3 lần đặt giỏ, xem giỏ, preview, đặt đơn, hủy đơn và xóa dòng giỏ, tức khoảng 8 request cho mỗi đơn.

## Bất biến

Tất cả các lần chạy có oracle đều đạt INV-01 đến INV-12, kể cả khi quá tải, khi flash sale cạn suất và khi cố ý làm mất phản hồi đầu tiên. Ba lần thăm dò đầu tiên (E0 ở 50/100/150 đơn/s) không có oracle do lỗi script, đã sửa. Lần E0 ở 50 đơn/s được chạy lại và đạt.

## E0: một API instance

Thăm dò công suất (LOAD-01, mỗi mức một lần, giữ 1 phút):

| Tải chào (đơn/s) | Đạt được (đơn/s) | Checkout p50 / p95 / p99 (ms) |
|---|---|---|
| 25 | 21,9 | 98 / 193 / 245 |
| 50 | 31,1 | 881 / 2 780 / 4 018 |
| 100 | 32,6 | 896 / 3 117 / 4 477 |
| 150 | 34,9 | 915 / 2 834 / 4 212 |

Hệ thống bão hòa ở khoảng **32 đơn/s (≈ 265 request/s)**. Điểm nghẽn là PostgreSQL: nó dùng 155–220 % trên giới hạn 200 %, trong khi API chỉ dùng khoảng 51 % của 1 CPU. Không có lỗi hệ thống ở bất kỳ mức nào. Quá tải chỉ biểu hiện bằng độ trễ tăng.

LOAD-01 ở tải tham chiếu 25 đơn/s, 3 lần:

| Lần | Checkout p50 / p95 / p99 (ms) | Lỗi hệ thống | CPU % (mean/peak) API, PostgreSQL |
|---|---|---|---|
| 1 | 51 / 178 / 228 | 0 % | 51/65, 154/219 |
| 2 | 80 / 180 / 238 | 0 % | 51/67, 166/213 |
| 3 | 100 / 331 / 624 | 0 % | 57/100, 167/211 |

Lần 3 nhiễu vì có unit test chạy cùng máy trong lúc đo. Lần 1–2 là số đại diện.

### OPEN-01: tải tham chiếu

**Tải tham chiếu = LOAD-01 ở 25 đơn/s** (≈ 180 request/s, giỏ 1–3 SKU phân tán) trên cấu hình lab ở trên, với pool DB tổng 10 kết nối. Ở mức này E0 đạt DEC-14: p95 ≈ 180 ms ≤ 500 ms, p99 ≈ 230 ms ≤ 1 000 ms, lỗi hệ thống 0 % < 1 %. Mức này là khoảng 75 % công suất bão hòa đo được. DEC-15 (giải phóng reservation) chưa đo riêng ở đây vì các workload tự hủy đơn.

## E2: hai API instance sau NGINX

| Cấu hình @ 25 đơn/s | Lần | Checkout p50 / p95 / p99 (ms) | CPU % API1, API2, PostgreSQL |
|---|---|---|---|
| E2, pool 10/instance (tổng 20) | 1 | 168 / 402 / 551 | 28, 29, 178 |
| | 2 | 192 / 403 / 568 | 29, 29, 189 |
| | 3 | 194 / 420 / 703 | 26, 26, 173 |
| E2, pool 5/instance (tổng 10) | 1 | 102 / 198 / 236 | 36, 36, 185 |
| | 2 | 99 / 192 / 218 | 37, 37, 180 |
| | 3 | 96 / 190 / 220 | 39, 35, 180 |

Thăm dò công suất E2 (pool 10): chào 50 đơn/s thì đạt 37,8 đơn/s (p95 2 651 ms); chào 75 đơn/s thì đạt 29,9 đơn/s (p95 6 000 ms).

**Kết luận E2 (PERF-03, PERF-04):**

- Thêm API instance **không tăng công suất** khi PostgreSQL là điểm nghẽn. Công suất bão hòa chỉ nhích từ khoảng 32 lên khoảng 38 đơn/s.
- Giữ pool 10 mỗi instance thì tổng kết nối tăng gấp đôi, và độ trễ ở tải tham chiếu **xấu đi** (p95 180 → 400 ms) vì nhiều truy vấn đồng thời tranh 2 CPU của DB.
- Giữ tổng pool bằng E0 (5/instance) thì độ trễ trở lại mức E0 (p95 ≈ 193 ms).
- Pool phải được tính theo tổng mọi instance. Cấu hình E2 tham chiếu là **pool 5/instance**.

LOAD-02 (SKU nóng, giỏ 2–5 dòng, 25 đơn/s, một lần mỗi cấu hình): E0 p95 377 ms; E2 pool 10 p95 1 240 ms; E2 pool 5 p95 350 ms. Không có deadlock thành lỗi và không có lỗi hệ thống. Tranh khóa SKU nóng cũng chịu cùng hiệu ứng pool.

LOAD-05 (cố ý làm mất phản hồi đầu tiên bằng timeout 1 ms, retry cùng key, rồi replay): E0 có 1 498 key, E2 có 1 071 key. `replay_mismatch = 0`, mọi replay trả đúng đơn cũ với `Idempotency-Replayed: true`, kể cả khi retry rơi vào instance khác. INV-05 đạt. Độ trễ vượt DEC-14 vì 50 VU không có think time đẩy hệ thống tới sát bão hòa. Workload này dùng để kiểm tính đúng.

LOAD-03 (flash sale, 300 VU tranh 250 suất): E0 và E2 đều có đúng **250 đơn thành công**, không bán vượt. 6 435 / 6 614 lượt bị từ chối toàn bộ theo nghiệp vụ, 0 lỗi hệ thống, INV-09/10 đạt. Độ trễ của lượt thành công cao (p95 2,1–2,5 s) vì 300 VU không nghỉ tạo tải gấp nhiều lần tải tham chiếu.

## E3: E2 + cache Redis cho catalog (LOAD-04)

LOAD-04: 150 lượt đọc/s (list 40 %, detail 45 %, flash sale 15 %) cùng 10 đơn/s, pool 10/instance, 2 API. Chỉ khác nhau ở cache.

| Cấu hình | Lần | Đọc p95 list / detail / flash (ms) | Checkout p50 / p95 / p99 (ms) | CPU % PostgreSQL mean |
|---|---|---|---|---|
| E2 (không cache) | 1 | 268 / 247 / 197 | 311 / 529 / 689 | 194 |
| | 2 | 274 / 254 / 198 | 312 / 550 / 703 | 201 |
| | 3 | 282 / 266 / 208 | 315 / 572 / 697 | 206 |
| E3 (cache) | 1 | 3,1 / 5,0 / 3,2 | 19 / 28 / 35 | 54 |
| | 2 | 3,0 / 5,2 / 3,2 | 19 / 29 / 41 | 47 |
| | 3 | 2,9 / 4,4 / 2,8 | 18 / 31 / 45 | 54 |

**Kết luận E3 (PERF-05):** cache cắt phần lớn tải đọc khỏi PostgreSQL (CPU DB ≈ 200 % → ≈ 50 %). Đọc nhanh hơn khoảng 50 lần, và checkout chạy song song cũng nhanh hơn khoảng 20 lần vì DB không còn bị đọc chiếm.

Giới hạn của kết quả này:

- Workload chỉ có một trang list và 100 trang chi tiết, nên tỷ lệ hit rất cao. Catalog thật với nhiều bộ lọc sẽ hit ít hơn.
- Quota flash sale trong cache có thể cũ tối đa 5 s. Phần này chỉ để hiển thị; checkout luôn đọc PostgreSQL.
- Dồn tải khi cache lạnh có xảy ra: 12 request đồng thời đều miss trong test. Lab không thấy ảnh hưởng đáng kể vì TTL 30 s và số key ít, nên chưa thêm singleflight (RES-08).

## E4: E3 + rate limit (LOAD-09)

Ngân sách rate limit được đặt theo công suất đo trên chính cấu hình E3: 2 API, bật cache, pool 5/instance. E2 và E4 trong mục này cũng dùng pool 5/instance.

### Công suất E3

LOAD-01, mỗi mức một lần, warm-up 20 s, giữ 1 phút, tối đa 600 VU (`tests/load/probe-e3.sh`):

| Tải chào (đơn/s) | Đạt được (đơn/s) | Request/s | Checkout p50 / p95 / p99 (ms) | CPU % PostgreSQL mean |
|---|---|---|---|---|
| 30 | 26,2 | 216 | 102 / 206 / 304 | 169 |
| 35 | 28,9 | 238 | 301 / 1 701 / 2 819 | 163 |
| 40 | 29,5 | 244 | 874 / 3 503 / 5 114 | 177 |
| 50 | 29,4 | 243 | 1 181 / 4 335 / 6 106 | 180 |
| 60 | 29,3 | 241 | 1 212 / 4 319 / 6 326 | 203 |

"Đạt được" tính trên cả lần chạy, gồm 20 s tăng tải, nên ở 30 đơn/s con số này là 26,2 dù mọi lượt đều được phục vụ. Không có lỗi hệ thống ở mức nào.

**Công suất E3 = 30 đơn/s.** Đây là mức cao nhất mà checkout p95 còn ≤ 500 ms. Từ 35 đơn/s độ trễ tăng vọt, và lượng xử lý dừng ở khoảng 240 request/s (≈ 30 đơn/s), gần bằng E0 (≈ 32 đơn/s). Cache không giúp checkout vì LOAD-01 chỉ đọc catalog lúc setup. PostgreSQL vẫn là điểm nghẽn.

Như vậy giả định ở lần đo đầu là sai. Lần đó cho rằng ngân sách 30 đơn/s quá thấp so với một cấu hình có cache và 2 instance. Thực tế, công suất checkout của E3 không cao hơn E0.

### LOAD-09 với ngân sách theo công suất E3

- Ngân sách: `RATE_LIMIT_CHECKOUT_TOTAL=30/s` (bằng công suất E3) và `RATE_LIMIT_CART_TOTAL=165/s` (5,5 × 30). Nhóm giỏ gồm thêm/xóa dòng, xem giỏ và preview.
- Lớp theo IP/phiên tắt, vì mọi request k6 đến từ một IP.
- Tải: ba pha, mỗi pha 1 phút. Pha thường 22 đơn/s (75 % công suất, làm tròn xuống vì k6 cần số nguyên), pha quá tải 88 đơn/s (4 ×). Tối đa 400 VU, seed 1 500 tài khoản.
- k6 retry 429 ở bước đặt đơn sau `Retry-After` bằng cùng key, tối đa 3 lần. Mỗi lần bị từ chối đều được đếm.
- Script: `tests/load/batch-load09-e3-budget.sh`.

| Cấu hình | Lần | Trước: đơn, p95 (ms) | Quá tải: đơn thành công, p95 / p99 (ms) | Quá tải: 429 (giỏ / preview / đặt đơn) | Sau: đơn, p95 / p99 (ms) | Lỗi hệ thống |
|---|---|---|---|---|---|---|
| E2 (không giới hạn) | 1 | 1 321, 200 | 2 292, 3 421 / 4 993 | 0 | 1 308, 991 / 2 300 | 0 % |
| E4 (rate limit) | 1 | 1 321, 29 | 790, 508 / 916 | 3 868 (3 081 / 787 / 0) | 1 320, 201 / 277 | 0 % |
| | 2 | 1 321, 105 | 728, 392 / 700 | 3 778 (2 921 / 857 / 0) | 1 320, 198 / 258 | 0 % |
| | 3 | 1 320, 28 | 805, 494 / 999 | 3 876 (3 058 / 818 / 0) | 1 321, 200 / 221 | 0 % |

- Pha sau của lần E4 thứ 2 có thêm 1 lượt 429 ở bước giỏ.
- E2 bỏ 3 001 lượt vì k6 đã dùng hết 400 VU, nên tải thực sự chào vào E2 thấp hơn 88 đơn/s. E4 chỉ bỏ 13–37 lượt.
- CPU PostgreSQL trung bình: E2 168 %, E4 141–146 %.
- Tất cả các lần chạy đều có oracle `0 invariant(s) violated`.

Pha "trước" của E4 nhanh hơn E2 (p95 28–105 ms so với 200 ms), dù cache và rate limit đều không tác động lên pha này. E2 chỉ chạy một lần, nên phần chênh này được xem là nhiễu giữa các lần chạy, không phải tác dụng của E4.

**Kết luận E4 (PERF-06):**

- **E4 vẫn nhận ít đơn hơn E2 khi quá tải:** 728–805 đơn so với 2 292, tức khoảng một phần ba. Đổi ngân sách theo công suất E3 không giải quyết được điều này.
- **Lượt được nhận nhanh hơn rõ rệt.** p95 là 0,39–0,51 s so với 3,4 s, và p99 là 0,7–1,0 s so với 5,0 s. Lần 1 vượt ngưỡng DEC-14 (500 ms) 8 ms.
- **Hồi phục ngay.** Pha sau của E4 đạt đủ 1 320 đơn với p95 ≈ 200 ms, ngang pha trước của E2. E2 còn tồn đọng: 1 308 đơn, p95 991 ms, p99 2,3 s.
- Không có lỗi hệ thống. Request bị từ chối không giữ hàng.
- **Ngân sách checkout không lần nào bị chạm:** 0 lượt 429 ở `POST /orders`. Mọi lượt bị từ chối nằm ở nhóm giỏ.
  - Rate limit tính theo từng request, trong khi một hành trình mua cần 3–4 request nhóm giỏ liên tiếp được nhận rồi mới tới bước đặt đơn.
  - Lượt bị cắt giữa chừng vẫn gửi request xóa dòng giỏ, và các request này cũng tiêu ngân sách giỏ.
  - Ở 88 hành trình/s × khoảng 5 request nhóm giỏ, nhu cầu ≈ 440 request/s so với ngân sách 165/s. Kết quả là chỉ khoảng 12–13 đơn/s đi hết hành trình, chưa tới một nửa ngân sách checkout.
- Kể cả khi nhóm giỏ không chặn, ngân sách checkout bằng công suất chỉ cho tối đa khoảng 30 × 60 + 30 (burst) ≈ 1 830 đơn trong phút quá tải, vẫn ít hơn 2 292 của E2.
  - E2 nhận nhiều hơn bằng cách xếp hàng: lượt được nhận chậm, một phần hoàn tất sau khi pha quá tải đã hết (k6 cho lượt đang chạy thêm tối đa 30 s), và pha sau bị chậm theo.
  - "Nhận ít nhất bằng E2 mà p95 thấp hơn" không đạt được khi ngân sách đặt ở công suất. Đây là đánh đổi của từ chối sớm.
- Lần đo đầu (pool 10/instance, 25 → 100 → 25 đơn/s, ngân sách 30/s và 170/s) cho cùng xu hướng: E2 nhận 2 291 đơn (p95 3,3 s), E4 nhận 675–1 043 đơn (p95 0,6–1,9 s).
- Hướng tiếp theo nếu muốn E4 nhận nhiều đơn hơn: chỉ giới hạn ở bước vào hành trình (lần thêm giỏ đầu tiên hoặc theo phiên) thay vì từng request, không tính request xóa dòng vào ngân sách, rồi đo lại E4 với chỉ ngân sách checkout.
- Lớp theo phiên/IP chưa được đo bằng tải. Hành vi của nó được kiểm trong `internal/ratelimit` (cookie giả dùng chung ngân sách theo IP) và `test/rate_limit_test.go`.

## Chưa làm và giới hạn

- **E1** (transactional outbox + RabbitMQ) chờ Phase 06; **OPEN-03** chốt sau E1.
- k6 chạy cùng máy với hệ thống được đo. CPU của k6 (≤ 4 CPU) cạnh tranh với PostgreSQL ở mức hệ điều hành.
- PostgreSQL 2 CPU là điểm nghẽn ở mọi cấu hình. Bước tối ưu tiếp theo phải đo trong DB (`pg_stat_statements`, PERF-02/08): mỗi đơn tốn khoảng 8 request, mỗi request có một lần tra session.
- DEC-15 (95 % reservation giải phóng trong 30 s sau hạn) chưa có workload riêng. Expiry worker chạy chu kỳ 5 s trong lab.
- LOAD-06/07/08/10 chưa có workload k6. Các tình huống này đang được kiểm bằng integration test (TEST-15–21, TEST-22).
