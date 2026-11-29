# Brief: thiết kế các tính năng mới của Modebt (2026-11-29)

Bạn là designer. Chỉ THIẾT KẾ artboard, không code app. Làm trực tiếp trong `~/so-no/design/canvas/` (bản sao mới nhất của canvas https://claude.ai/artifact/NQn683T27Ebxb5d7FEz7Yf). KHÔNG publish, KHÔNG commit, KHÔNG sửa code ngoài `design/canvas/`. Lead (Claude) sẽ đưa lên canvas.

## Đọc trước
1. `design/canvas/BRIEF.md`: luật định dạng `.dc.html` (sai là canvas hỏng), màu, font Momo Trust Sans, từ ngữ (KHÔNG dùng chữ "nợ" trên giao diện), dữ liệu mẫu Tạp hóa Phú Lộc, phần phải trả.
2. Các artboard iPhone có sẵn `design/canvas/project/iPhone-*.dc.html` (thanh tab dưới 5 mục: Hôm nay · Khách · Ghi giọng nói · Cần trả · Báo cáo) và SME `SME-*.dc.html` (sidebar tím đậm). Giữ đúng ngôn ngữ thiết kế đó.
3. Nguồn tính năng: `~/Downloads/[MOMO CONTEST] WORKING SPACE.md` (Pillar 1, Pillar 2, persona cô chủ tiệm 45–60 tuổi và con 22–35 tuổi). Thiết kế cho người lớn tuổi: chữ ≥ 16px, nút ≥ 44pt, ít bước, nút to, tránh thuật ngữ.

## Dữ liệu mẫu bổ sung (dùng đúng các số này ở mọi màn, ghi nhãn "ước tính" khi là số AI tính)
- Tiền đang có: 4.200.000đ (tiền mặt trong ngăn kéo 1.800.000đ + tài khoản nhận tiền 2.400.000đ).
- Ngăn kéo ảo chia 3 phần: Dành trả nhà cung cấp 2.650.000đ (gồm 1.450.000đ đến hạn trong 7 ngày) · Tiền vốn quay vòng 1.050.000đ · Tiền lời tạm tính 500.000đ.
- Tháng 11: doanh thu 62.400.000đ, giá vốn 53.000.000đ, chi phí cửa hàng (điện, nước, mặt bằng, túi…) 3.100.000đ, lời khoảng 6.300.000đ. Câu chính: "Tháng 11 tiệm lời khoảng 6.300.000đ".
- Câu hỏi nhập hàng: "Nhập thêm 8 triệu bánh kẹo Tết được không?" → AI trả lời "Chưa nên nhập đủ 8 triệu ngay", gợi ý nhập 3.000.000đ trước, lý do: tiền đang có 4.200.000đ, 1.450.000đ phải trả trong 7 ngày (Sao Mai 05/12, Thành Công 01/12), chưa thu 730.000đ trong đó 550.000đ nên thu trước (Góc Phố, Sửa xe 24h); phần còn lại nhập sau 13/12 hoặc cân nhắc trả sau.
- Tiền về tự khớp: chuyển khoản 330.000đ nội dung "GOC PHO TT" → AI gợi ý khớp Quán cà phê Góc Phố (đủ số chưa thu) → xác nhận gạch sổ. Thêm trường hợp không chắc: 150.000đ nội dung "CK" → AI đưa 2 lựa chọn (Tiệm sửa xe 24h, Tiệm bánh Ngọt Ngào) và "Không phải tiền của khách".
- Chụp sổ cũ: ảnh một trang sổ giấy, AI đọc ra 6 dòng; 1 dòng chữ mờ cần chủ tiệm kiểm tra lại. Tên trong sổ là tên doanh nghiệp như bộ mẫu (không dùng tên người).
- Hóa đơn nhà cung cấp: phiếu giao hàng Nhà phân phối mì Sao Mai 850.000đ, hạn 05/12, 4 dòng hàng (mì gói các loại).
- Người cùng xem sổ: "Máy của con" (quyền: xem và ghi sổ), "Máy quầy 2" (chỉ xem). KHÔNG dùng tên người.
- Trả sau nhập hàng (MoMo Paylater): chỉ là gợi ý, chủ tiệm tự quyết. Hạn mức, phí, lãi để `[CHỖ TRỐNG]` (không bịa số). Ghi rõ "Điều kiện do đơn vị cung cấp dịch vụ quyết định". Không dùng logo MoMo.

## Artboard cần làm

### iPhone (390×844, mỗi file một màn; nhúng vào ngôn ngữ iPhone hiện có)
1. `iPhone-ScanBook.dc.html`: Chụp sổ cũ, khung camera có hướng dẫn căn trang, nút chụp lớn, "Chọn ảnh có sẵn".
2. `iPhone-ScanBookReview.dc.html`: Kết quả AI đọc sổ, danh sách dòng (tên, số tiền, ngày nếu có), dòng cần kiểm tra được đánh dấu, sửa từng dòng, nút "Đưa 6 khoản vào sổ".
3. `iPhone-ScanInvoice.dc.html`: Chụp hóa đơn nhà cung cấp → AI điền sẵn nhà cung cấp, số tiền, hạn trả, các dòng hàng; nút "Lưu nhập hàng chịu".
4. `iPhone-Drawer.dc.html`: Ngăn kéo ảo, ô "Tiền đang có" (nhập nhanh hoặc đếm theo mệnh giá), thanh chia 3 phần có màu, câu giải thích một dòng ("Ngăn kéo có 4,2 triệu, nhưng 2,65 triệu là tiền trả nhà cung cấp").
5. `iPhone-AutoMatch.dc.html`: Tiền về, thẻ khớp tự động + trường hợp không chắc, hoàn tác.
6. `iPhone-AskBuy.dc.html`: Hỏi trước khi nhập hàng, hỏi bằng giọng nói hoặc gõ, câu trả lời có/chưa nên rõ ràng ở đầu, 3 lý do bằng số, đề xuất chia đợt, dòng tiền 14 ngày tới (biểu đồ cột đơn giản bằng div/SVG), thẻ gợi ý trả sau (mở màn 7).
7. `iPhone-Paylater.dc.html`: Chi tiết gợi ý trả sau nhập hàng, vì sao gợi ý, khoản đề xuất, các ô `[CHỖ TRỐNG]`, nút "Tìm hiểu thêm" và "Để sau", cảnh báo nhẹ chỉ dùng khi chắc trả được.
8. `iPhone-Profit.dc.html`: Báo cáo lãi lỗ tháng, câu một dòng to, 4 dòng cấu phần, so với tháng trước `[CHỖ TRỐNG]`, nút "Nhập chi phí tháng này".
9. `iPhone-DueAlert.dc.html`: Báo trước hạn trả, mô phỏng thông báo màn khóa ("Còn 2 ngày: trả Đại lý Thành Công 600.000đ") và lịch trả theo tuần của mọi nhà cung cấp, chỉ báo cho chủ tiệm.
10. `iPhone-Weekly.dc.html`: Tóm tắt tuần, khách nên thu trước tuần này, khoản sắp đến hạn, "AI tìm ra 3 khoản chưa ghi đủ" (giá trị tuần đầu).
11. `iPhone-Family.dc.html`: Sổ dùng chung nhiều máy, danh sách máy và quyền, mời bằng mã hoặc link, lịch sử "ai ghi khoản nào".
12. `iPhone-Login.dc.html`: Đăng nhập bằng số điện thoại + mã OTP, thông điệp "Đổi máy không mất sổ", trạng thái đã sao lưu.
13. Sửa `iPhone-Overview.dc.html` thêm lối vào các tính năng mới (thẻ Ngăn kéo ảo, nút Chụp sổ/Chụp hóa đơn, ô "Hỏi trước khi nhập hàng") mà không làm rối màn. Có thể sửa `iPhone-Entry.dc.html` thêm lựa chọn "Chụp hóa đơn".

### Webapp SME (1440, gốc co giãn, xem được ở 390px)
14. `SME-Cashflow.dc.html`: Dòng tiền, ngăn kéo ảo + lãi lỗ tháng + dòng tiền 14 ngày.
15. `SME-AskBuy.dc.html`: Hỏi trước khi nhập hàng, bản máy tính (khung hỏi bên trái, phân tích bên phải).
16. `SME-Import.dc.html`: Nhập từ ảnh, kéo thả ảnh sổ cũ hoặc hóa đơn, bảng kết quả AI để duyệt.
17. Thêm mục menu "Dòng tiền" và "Nhập từ ảnh" vào sidebar các màn SME, link tới artboard mới; mục "Người dùng chung" trong `SME-Settings.dc.html`.

Mọi link giữa artboard phải trỏ tới file có thật. Màn AI luôn có cách sửa/từ chối gợi ý và nhãn nhỏ "AI gợi ý, bạn kiểm tra lại".

## canvas.json
Thêm từng artboard mới vào `boards` và `order`, giữ nguyên mọi key khác:
- iPhone mới: lưới 4 cột x = 6600, 7080, 7560, 8040; hàng y = 0, 960, 1920 (theo thứ tự 1→12), w 390, h 844, title "iPhone · <tên tính năng>".
- SME mới: cột x = 8640, y = 0, rồi nối tiếp phía dưới cách 120px; w 1440; `"expand":"fill"`; title "Modebt SME · <tên>".
- Thêm 1 note tiêu đề trong `notes` + `noteOrder`: id `t-new`, `{"kind":"title1","maxW":3500,"text":"Tính năng mới (thiết kế)","x":6600,"y":-300}`.

## Kiểm tra trước khi báo xong
- Parse mọi file bằng HTML parser (mọi thẻ đóng đúng), mọi `href` tới `.dc.html` có thật, `canvas.json` hợp lệ.
- `python3 design/canvas/preview.py` rồi chụp ảnh từng artboard mới (390×844 / 1440) bằng Playwright vào `design/canvas/review-shots/new-*.png`, tự xem và sửa chỗ tràn chữ, chồng lấn, chữ nhỏ.
- Grep không còn chữ "nợ", "VietQR", tên người trong file mới.
- Viết `design/canvas/NEW-FEATURES.md`: danh sách file đã thêm/sửa, quyết định thiết kế chính, việc còn lại.
