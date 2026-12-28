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

## 4. Sơ đồ và biểu đồ

Sơ đồ phải đơn giản, có cấu trúc rõ ràng, nhưng vẫn giữ đúng nội dung cần mô tả.

- Vẽ bằng TikZ ngay trong LaTeX, không dùng ảnh chụp màn hình.
- **Không tô màu:** chỉ dùng nét đen trên nền trắng. Không đặt `fill=…`, không dùng màu cho chữ hay đường.
- Khối là hình chữ nhật góc vuông, chữ căn giữa. Các khối cùng vai trò có cùng kích thước.
- Xếp khối theo hàng hoặc cột thẳng (lưới), không đặt tự do.
- Mũi tên chỉ đi ngang hoặc dọc. Khi cần rẽ, dùng đường gấp khúc vuông góc (`|-`, `-|`). Không vẽ đường chéo, đường cong hay mũi tên hai chiều.
- Mỗi sơ đồ chỉ thể hiện một ý, chẳng hạn kiến trúc theo lớp, quan hệ giữa các bảng hoặc chuyển trạng thái. Khi có quá nhiều khối, gộp các khối cùng loại (ví dụ "Các tiến trình API", "Các tiến trình nền") hoặc chuyển chi tiết vào bảng hay văn bản.
- Nhãn trên mũi tên ngắn, cỡ chữ nhỏ (`\scriptsize`), đặt cạnh đường và không đè lên đường hay khối khác.
- ERD chỉ ghi tên bảng và loại quan hệ (1--1, 1--n). Các cột quan trọng được giải thích trong văn bản.
- Hạn chế trang trí như ngoặc nhọn, khung nét đứt hay chú thích rời. Chỉ dùng khi thật cần để hiểu sơ đồ.
- Biểu đồ số liệu (chương 5) dùng trục có nhãn và đơn vị rõ ràng, phân biệt các chuỗi bằng kiểu nét hoặc ký hiệu điểm thay cho màu.
- Mọi hình có chú thích (`\caption`) ngắn gọn và được nhắc tới trong văn bản trước khi xuất hiện.

## 5. Bảng, công thức và đoạn văn

- Bảng dùng đủ đường kẻ ngang và dọc (full border) với `tabularx`, gọi `\fulltablestretch` để giãn dòng. Hàng tiêu đề in đậm. Chú thích bảng đặt phía trên bảng.
- Đưa thông số cụ thể vào bảng (thời hạn, giới hạn, ngưỡng…), không để người đọc phải đoán.
- Không dùng công thức toán phức tạp. Khi cần, giải thích ý nghĩa bằng lời và trích nguồn.
- Đoạn văn khoảng 3–6 câu. Mỗi câu một ý chính. Hai đoạn ngắn liền nhau cùng nói về một ý thì gộp lại, tránh để nhiều đoạn chỉ một hai câu.
- Diễn đạt như người viết báo cáo bình thường: tránh câu dịch máy hoặc câu ghép khiên cưỡng, ví dụ viết "khi chạy, container dùng một tài khoản thường thay vì tài khoản root" thay cho "chạy bằng người dùng không có quyền quản trị".
