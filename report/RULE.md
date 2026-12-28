# Quy tắc viết báo cáo SaleScale

Áp dụng cho mọi nội dung trong `sections/`, kể cả chú thích hình, bảng và phụ lục. Đọc file này trước khi viết hoặc sửa bất kỳ chương nào.

## 1. Hạn chế nhắc tới tài liệu cục bộ của dự án

Người đọc báo cáo không mở được kho mã, nên không dẫn họ tới tệp hay thư mục nội bộ.

- Không nhắc tới cây thư mục, đường dẫn hay tên tệp tài liệu nội bộ, ví dụ `docs/`, `docs/product/prd.md`, `report/evidence/`, `CONTENT.md`, `RA_SOAT_*.md`, các tệp Markdown hay biên bản kiểm tra.
- Trình bày thẳng nội dung cần thiết: quy tắc nghiệp vụ, bất biến, quyết định thiết kế, kết quả kiểm thử. Ví dụ, viết "nhóm chốt tải tham chiếu ở … đơn/s", không viết "xem `benchmark-phase-07.md`".
- Mã yêu cầu như `INV-01`, `DEC-14`, `LOAD-05` được dùng khi đã giải thích nghĩa ở lần xuất hiện đầu tiên hoặc có trong bảng hay phụ lục truy vết.
- Tên thành phần phần mềm (PostgreSQL, Redis, k6…), tên bảng dữ liệu và endpoint API được dùng khi cần cho lập luận kỹ thuật. Chỉ trích đoạn mã ngắn khi đoạn mã đó giải thích được cơ chế.
- Nguồn bên ngoài (tài liệu chính thức, bài báo) trích dẫn qua `references.bib`. Đường dẫn kho mã công khai chỉ đặt ở trang bìa hoặc phụ lục.

## 2. Không ghi mã commit trong báo cáo

- Không viết mã băm commit (`6058c55`, `cc2f767`…), tên nhánh hay số pull request vào nội dung báo cáo.
- Khi cần chỉ phiên bản được đo, mô tả bằng lời, ví dụ "phiên bản hoàn chỉnh có outbox và worker thông báo" hoặc "phiên bản dùng cho đợt đo Giai đoạn 2", kèm cấu hình máy và cấu hình lab.
- Mã định danh lần chạy (run ID) chỉ dùng trong phụ lục số liệu khi cần đối chiếu từng lần đo, không đưa vào phần lập luận của các chương.

## 3. Không dùng từ địa phương

- Viết bằng tiếng Việt chuẩn, trung tính, phù hợp văn bản học thuật.
- Không dùng từ hay cách nói mang sắc thái vùng miền hoặc khẩu ngữ, ví dụ "hổng", "nè", "vậy đó", "xài", "dzô", "chút xíu", "mần", "bển".
- Ưu tiên từ phổ thông: "dùng" thay cho "xài", "một chút" thay cho "chút xíu", "không" thay cho "hổng".
- Thuật ngữ chuyên ngành giữ theo cách dùng phổ biến (transaction, idempotency, outbox, p95…). Giải thích bằng tiếng Việt ở lần xuất hiện đầu tiên hoặc trong danh mục từ viết tắt.
