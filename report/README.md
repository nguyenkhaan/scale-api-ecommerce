# Báo cáo Đồ án 1 (SE121) – SaleScale

Mở [main.tex](main.tex) để sửa thông tin bìa và thứ tự các chương. Điền số nhóm ở lệnh `\groupnumber`. [CONTENT.md](CONTENT.md) là đề cương để nhóm tham khảo khi viết.

## Biên dịch

Chạy trong thư mục `report/` với TeX Live hoặc TinyTeX có pdfLaTeX, BibTeX và latexmk.

```sh
latexmk
```

Nếu PowerShell chưa nhận lệnh `latexmk` và TinyTeX nằm trong thư mục mặc định của người dùng, chạy các lệnh sau trong cùng cửa sổ PowerShell.

```powershell
$env:Path = "$env:APPDATA\TinyTeX\bin\windows;$env:APPDATA\TinyTeX\tlpkg\tlperl\bin;$env:Path"
latexmk
```

Mở `main.pdf` sau khi latexmk chạy xong. LaTeX cần nhiều lượt để đặt khung bìa và điền số trang vào mục lục. Nếu Foxit đang giữ tệp, đóng tab PDF đó trước khi biên dịch lại.

Trong VS Code, đặt `latex-workshop.latex.outDir` thành `%DIR%/build` và dùng trình xem PDF nội bộ để xem `build/main.pdf` trong lúc viết. Dùng `latexmk -pvc -view=none` để tự biên dịch lại khi lưu. Nếu dùng Make, các lệnh tương ứng là `make` và `make watch`.

Nếu bản TeX Live tối giản thiếu gói, cài thêm bằng lệnh sau.

```sh
tlmgr install latexmk memoir vntex babel-vietnamese babel-english hyphen-vietnamese biblatex csquotes anyfontsize placeins dblfloatfix lineno makecell mathtools caption subfig fancyhdr pgf rsfs
```

## Viết báo cáo

- `sections/front/` chứa trang bìa, lời cảm ơn, danh sách từ viết tắt và tóm tắt.
- `sections/chapters/` chứa sáu chương theo thứ tự trong mục lục. Viết nội dung vào vị trí `\placeholder`. Mặc định lệnh này không in chữ ra PDF.
- `sections/appendices/` chứa các phụ lục A–D. LaTeX tự đánh số chương, mục và phụ lục.
- `figures/` chứa hình theo chương. Ví dụ, đặt `erd.pdf` vào `figures/03-system-design/` và chèn bằng `\includegraphics[width=\linewidth]{03-system-design/erd.pdf}`.
- `references.bib` chứa nguồn tham khảo. Sau khi thêm nguồn và dùng `\cite{key}`, bỏ dấu `%` trước `\printbibliography[heading=none]` ở cuối `main.tex`. Giữ `\printbibheading` để tiêu đề vẫn có trong mục lục.

Định dạng chung nằm trong `project.cls`. Phần khung và logo bìa nằm trong `sections/front/cover.tex` và `figures/00-cover/`.
