# Brief: review và hoàn thiện thiết kế Sổ Nợ (canvas)

Bản thiết kế đang ở canvas https://claude.ai/artifact/NQn683T27Ebxb5d7FEz7Yf. Thư mục này là bản sao MỚI NHẤT của canvas. Bạn sửa trực tiếp các file ở đây; lead (Claude) sẽ publish lên canvas. KHÔNG tự publish, KHÔNG commit.

## Bối cảnh
- Sản phẩm: sổ ghi nợ điện tử cho tiệm tạp hóa Việt Nam (đọc `~/so-no/docs/specs/2026-11-28-so-no-design.md` và PRD tóm tắt trong `~/so-no/docs/briefs/2026-11-28-ux-pass-2-prd.md`).
- Màu theo nhận diện MoMo nhưng KHÔNG dùng logo, tên hay hình nhân vật của MoMo. Chân trang luôn có "Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo".
- Font Momo Trust Sans (Google Fonts, giấy phép mở; font của MoMo trên momo.vn). Màu chính #A50064, nhấn #D82D8B, nền hồng nhạt #FDF2F8, nền app #F6F4F7, chữ #1F1F23, chữ phụ #5F5F6B, nợ #B42318, đã trả #15803D, Zalo #0068FF.
- Dữ liệu mẫu "Tạp hóa Phú Lộc" (khách là doanh nghiệp, KHÔNG dùng tên người) phải khớp giữa mọi màn: Quán cà phê Góc Phố 330.000đ (cao, lỡ hẹn 2 lần), Tiệm sửa xe 24h 220.000đ (cao, chưa thu 45 ngày), Quán cơm Bình Dân 70.000đ (vừa, hẹn thanh toán hôm nay), Tiệm bánh Ngọt Ngào 60.000đ, Văn phòng phẩm Sao Việt 50.000đ, Nhà sách Tri Thức 0đ. Tổng 730.000đ; thời gian chưa thu 190.000 / 240.000 / 300.000. Lời nhắc dùng "Kính gửi <tên>" và "quý khách".
- Người dùng ĐÃ XÓA phần Hỏi đáp khỏi landing: không thêm lại.

## File
- `project/canvas.json`: chỉ mục. Mỗi artboard một entry trong `boards` (x, y, w, h, title, `"expand":"fill"` cho trang web) và một tên trong `order`. Giữ nguyên mọi key khác.
- `project/*.dc.html`: mỗi artboard một file.
- Ảnh nhân vật: trong file dùng URL `/_blob/<id>`; GIỮ NGUYÊN các URL đó. Bản xem trước cục bộ ở `assets/`:
  - `/_blob/6953f8df7374ac111b4f3e7d2901c603` = assets/so-no-shopkeeper-v1.webp
  - `/_blob/6dfbb07880a4f0fd4e0b47e389c6484c` = assets/so-no-customer-qr.webp
  - `/_blob/ee0a4044be40bd4a65e342dd8f61b92a` = assets/so-no-uncle-reminder.webp
  - `/_blob/e60686e0451ab3005cc5a0ecdc451ce4` = assets/so-no-owner-voice.webp
  - `/_blob/e50558abb5175bdf638e606b2afef62a` = assets/so-no-handover.webp

## Luật định dạng .dc.html (sai là canvas hỏng, không báo lỗi)
- Giữ nguyên dòng `<script src="./support.js"></script>` trong `<head>`, khối `<x-dc>…</x-dc>`, `<helmet>` (chỉ link Google Fonts + style cơ bản), và khối `<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":W,"height":H}}'>` với `class Component extends DCLogic { renderVals() { return {}; } }`.
- Mọi phần tử phải đóng thẻ, mọi thuộc tính phải có ngoặc kép. Style viết inline `style="…"`. Bố cục bằng flex/grid + gap. Trang web: gốc co giãn (không cố định px width), có `max-width`, hiển thị được ở bề ngang 390px (menu xếp chồng, bảng rộng cuộn ngang trong hộp `overflow-x: auto`).
- Không emoji; icon là SVG nét inline có `aria-hidden="true"`; nút chỉ có icon phải có `aria-label`. Dùng `<button>`, `<a href>`, `<input>` + `<label>` thật. Tương phản chữ ≥ 4.5:1.
- Không mạng ngoài trừ Google Fonts và các URL `/_blob/` có sẵn. Không `<iframe>`, không script dựng UI.
- Link giữa các artboard: `<a href="App-Customers.dc.html">`.
- Không số liệu bịa (lượt tải, đánh giá, lời chứng thực). Thiếu thông tin thì để `[CHỖ TRỐNG]`.

## Việc cần làm
1. **Review**: viết `REVIEW.md` ở thư mục này. Mỗi vấn đề: artboard, mô tả, mức độ (cao/vừa/thấp), cách sửa. Xem: thứ bậc thị giác, nhất quán giữa các màn, tương phản và khả năng tiếp cận, chữ tiếng Việt (chính tả, giọng thân thiện, ngắn), khớp số liệu, hiển thị ở 1024 / 1280 / 1440 và 390px, các trạng thái còn thiếu (trống, đang tải, lỗi), độ đẹp của ảnh nhân vật trong bố cục landing (kích thước, chỗ đặt, khoảng trắng).
   Có thể xem trước bằng Playwright: mở file .dc.html trực tiếp (thẻ `<x-dc>` hiển thị như div), tạm thay `/_blob/…` bằng file trong `assets/` CHỈ trong bản copy để chụp ảnh, không sửa file thật. Lưu ảnh vào `review-shots/`.
2. **Hoàn thiện**: sửa các file theo REVIEW.md (giữ phong cách hiện có, không đổi màu thương hiệu). Bổ sung các artboard còn thiếu cho webapp máy tính, cùng sidebar và ngôn ngữ thiết kế:
   - `App-Reports.dc.html` (Báo cáo: thẻ chỉ số, tuổi nợ, bảng nên thu trước),
   - `App-Settings.dc.html` (Cài đặt: thông tin tiệm, tài khoản nhận tiền với xem trước VietQR mẫu),
   - `App-Welcome.dc.html` (sổ trống lần đầu: Bắt đầu sổ mới / Xem thử với dữ liệu mẫu + bước nhập tên tiệm và ngân hàng có "Để sau"),
   - `Statement.dc.html` (trang khách xem sổ qua link, mở trên máy tính: VietQR + nút sao chép/lưu ảnh, số còn nợ, lịch sử).
   Nối các link menu "Báo cáo", "Cài đặt" tới artboard mới. Thêm mỗi artboard mới vào `canvas.json` (cột x = 1560, nối tiếp phía dưới App-Remind: y = 4200, 5220, … cách nhau 120px theo chiều cao; w 1440; `"expand":"fill"`; `title` tiếng Việt) và vào `order`.
3. Kiểm tra lại: mọi thẻ đóng đúng (parse bằng một HTML parser), mọi link trỏ tới file có thật, `canvas.json` là JSON hợp lệ.
4. Báo tóm tắt: các file đã sửa/thêm, 5 thay đổi quan trọng nhất, việc còn lại.

## Từ ngữ (đã chốt 28/11)
Tránh "nợ", "trả nợ", "đòi nợ" vì nghe nặng nề. Dùng:
- Phía chủ tiệm: "chưa thu" (số tiền khách còn lại), "mua chịu" (một lần bán chịu), "ghi sổ" (hành động ghi), "nhận tiền", "nhắc thanh toán", "thời gian chưa thu", "báo cáo bán chịu".
- Phía khách: "cần thanh toán", "thanh toán", "đã thanh toán đủ", "hẹn thanh toán". Kênh thanh toán gọi là "mã thanh toán MoMo" / "quét mã bằng MoMo" (không dùng chữ VietQR).
- Tên sản phẩm: **Modebt** (đã đổi 28/11, thay cho "Sổ Nợ"). Không dùng chữ "MoMo" trong tên hay logo; giữ dòng chân trang dự thi.

## Phải trả (thêm 28/11)
Modebt quản lý công nợ cho SME gồm phải thu (khách mua chịu) và phải trả (nhập hàng chịu từ nhà cung cấp).
- Từ ngữ phía phải trả: "cần trả", "hạn trả", "nhập hàng chịu", "đã trả nhà cung cấp". Không nhắn tin cho nhà cung cấp; chỉ nhắc chủ cửa hàng trước hạn.
- Dữ liệu mẫu nhà cung cấp: Đại lý nước giải khát Thành Công 1.200.000đ (600.000đ hạn 01/12, 600.000đ hạn 13/12), Nhà phân phối mì Sao Mai 850.000đ (hạn 05/12), Gạo Đồng Xanh 600.000đ (hạn 12/12), Dầu ăn Phương Nam 0đ. Tổng cần trả 2.650.000đ; đến hạn trong 7 ngày 1.450.000đ; cần trả nhiều hơn chưa thu 1.920.000đ.
- Màu cho số tiền cần trả: #93370D (cam đất), khác màu chưa thu.
- Artboard: App-Suppliers.dc.html (Nhà cung cấp); hộp thoại ghi sổ có lựa chọn thứ ba "Nhập hàng chịu".
