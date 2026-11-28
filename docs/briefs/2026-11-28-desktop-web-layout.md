# Brief: bố cục webapp cho máy tính (2026-11-28)

Người dùng nhận xét: bản webapp đang là giao diện điện thoại kéo giãn. Cần bố cục web thật cho màn hình rộng, vẫn giữ bản điện thoại hiện tại dưới 768px.
Giữ nguyên ngôn ngữ thiết kế hồng tím (biến CSS hiện có), tiếng Việt, chữ ≥ 16px (bảng có thể 15px), mục tiêu bấm ≥ 40px trên máy tính. Không đổi contract/backend; cần dữ liệu mới thì ghi đề xuất vào báo cáo.

## Điểm ngắt
- `< 768px`: giữ bố cục điện thoại hiện tại (thanh tab dưới, nút Ghi nhanh giữa, bottom sheet).
- `768–1279px` (tablet / laptop nhỏ): sidebar thu gọn chỉ icon (72px) + tooltip; nội dung 1 cột rộng tối đa 960px.
- `≥ 1280px` (máy tính): sidebar đầy đủ 248px; nội dung rộng tối đa 1360px, căn giữa.

## Khung (≥ 768px)
- **Sidebar trái** (nền trắng, viền phải mảnh): logo "Sổ Nợ"; 2 nút hành động chính trên cùng: "Ghi nợ" (nền gradient) và "Nhận tiền" (viền); nút "Ghi bằng giọng nói"; menu: Tổng quan (/), Khách hàng (/customers), Báo cáo, Cài đặt; cuối sidebar: tên tiệm + "Sổ riêng của bạn" + chân trang dự thi.
- **Thanh trên** (cao 64px): tiêu đề trang, ô tìm khách toàn cục (phím tắt `/`), nút ẩn/hiện số tiền.
- Không còn thanh tab dưới và nút nổi ở bản rộng.

## Trang
1. **Tổng quan (/)** – lưới 12 cột:
   - Hàng thẻ chỉ số (4 thẻ): Đang cho nợ · Khách còn nợ · Nợ quá 30 ngày (số tiền + % tổng) · Cần lưu ý (số khách rủi ro cao). Thẻ đầu nền gradient.
   - Trái 8 cột: "Cần thu hôm nay" dạng bảng ngắn (khách, lý do, số nợ, nút Nhắc); bên dưới biểu đồ tuổi nợ (3 thanh ngang 0–7 / 8–30 / >30 ngày, số tiền trên thanh) dùng dữ liệu `/api/reports`.
   - Phải 4 cột: ô ghi nhanh bằng chữ/giọng nói (gõ câu, Enter để phân tích) + danh sách 5 khách nợ nhiều nhất.
   - Sổ trống: màn chào hiện tại đặt giữa vùng nội dung, rộng tối đa 560px.
2. **Khách hàng (/customers và /customers/[id])** – master–detail:
   - Trái (khoảng 45%): bảng khách có thể sắp xếp theo cột: Khách (avatar + tên) · Số nợ · Nợ từ · Rủi ro (pill) · Hẹn trả; hàng đang chọn tô nền brand-tint; tìm và lọc (Tất cả / Còn nợ / Cần lưu ý); nút "+ Khách mới".
   - Phải: chi tiết khách đang chọn (thẻ tiêu đề gradient: tên, SĐT, số dư lớn, câu giải thích rủi ro; nút Ghi nợ · Nhận tiền · Nhắc · Hẹn trả · Link xem sổ; dòng thời gian nhóm theo ngày). URL `/customers/[id]` mở cả hai cột; chưa chọn khách → gợi ý "Chọn một khách để xem sổ".
   - Dưới 768px: giữ trang danh sách và trang chi tiết riêng như hiện tại.
3. **Ghi nợ / Nhận tiền**: trên máy tính là hộp thoại giữa màn hình (rộng 520px), không phải bottom sheet: ô chọn khách có gợi ý khi gõ, ô số tiền gõ bằng bàn phím thật (hiện `85.000đ` khi gõ, hiểu "85k"), chip +10k…, "Thêm món" thu gọn; Enter = Lưu, Esc = đóng. Bàn phím số tự vẽ chỉ hiện dưới 768px.
4. **Nhắc nợ**: 2 cột: trái chọn giọng + soạn sửa lời nhắc + nút Zalo/SMS/Sao chép; phải xem trước dạng màn hình điện thoại với bong bóng chat.
5. **Báo cáo**: thẻ chỉ số + biểu đồ tuổi nợ lớn + bảng "Nên thu trước" đầy đủ cột.
6. **Cài đặt**: form 2 cột (Thông tin tiệm · Tài khoản nhận tiền với xem trước mã VietQR mẫu).
7. **Trang khách xem sổ `/s/[token]`**: khách thường mở trên điện thoại; trên máy tính hiển thị 2 cột trong khung tối đa 960px: trái thẻ VietQR + nút sao chép/lưu ảnh, phải số còn nợ + lịch sử.

## Phím tắt (≥ 768px, có gợi ý trong tooltip)
`N` ghi nợ · `T` nhận tiền · `/` tìm khách · `Esc` đóng hộp thoại. Không kích hoạt khi đang gõ trong ô nhập.

## Kiểm thử và bàn giao
- Playwright thêm project "Desktop Chrome" (1440×900) bên cạnh "Mobile Chrome"; e2e luồng chính chạy ở cả hai; thêm test phím tắt và master–detail.
- Chụp ảnh `docs/screens/desktop-*.png` (1440×900) cho: tổng quan, khách hàng (đã chọn khách), hộp thoại ghi nợ, nhắc nợ, báo cáo, cài đặt, xem sổ; và `tablet-*.png` (1024×768) cho tổng quan + khách hàng. Ảnh điện thoại 360×780 giữ nguyên và phải không đổi bố cục.
- Commit từng phần; cuối cùng tsc / lint / unit / e2e; cập nhật `docs/track-b-report.md`.
