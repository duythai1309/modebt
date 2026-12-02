# Modebt — mascot AI và avatar

Bộ ba minh họa PNG nền trong suốt, phong cách 3D bo tròn, đồng bộ magenta/plum của Modebt. Tạo bằng imagegen theo yêu cầu chủ sản phẩm; không dùng logo bên ngoài. Bản gốc 1254×1254, giữ nguyên alpha.

| Asset | URL dùng trong web | Gợi ý hiển thị |
|---|---|---|
| Mascot trợ lý AI | `/illustrations/ai-mascot.png` | 40–56px ở bong bóng trợ lý; 96px ở lời chào |
| Avatar nam | `/illustrations/avatar-male.png` | 40–48px, `object-fit: contain` |
| Avatar nữ | `/illustrations/avatar-female.png` | 40–48px, `object-fit: contain` |

Các file nằm trong `public/illustrations/`. Có thể đặt trên nền trắng hoặc nền hồng nhạt. Người dùng có thể chọn avatar; không cần suy đoán giới tính từ tên. Bộ ảnh được bàn giao riêng, chưa thay giao diện chatbot/khách hàng trong lượt chỉ chỉnh Tổng quan.

## Bản đơn giản theo tham chiếu

- `/illustrations/ai-mascot-simple.svg`: khối tròn tím hồng, mặt trắng, hai mắt chấm và sao nhỏ; nền trong suốt, bản tĩnh 96×96 viewBox.
- `/illustrations/ai-mascot-thinking.svg`: nhún/ngiêng nhẹ, chớp mắt, sao sáng và ba chấm chạy lần lượt; nền trong suốt, viewBox 188×96. Tôn trọng `prefers-reduced-motion`. SVG giữ nét ở mọi kích thước và không cần package animation.
- `/illustrations/mascot-preview.html`: xem trực tiếp hai trạng thái và mô phỏng hội thoại.

Dùng bản động khi chatbot đang chờ trả lời, ví dụ `<img src="/illustrations/ai-mascot-thinking.svg" width="94" height="48" alt="Trợ lý đang suy nghĩ" />`; trạng thái thường dùng bản tĩnh 48×48. Bộ PNG 3D cũ vẫn giữ để so sánh. Bản SVG này được dựng bằng code để điều khiển chuyển động; ảnh người dùng gửi chỉ làm tham chiếu phong cách.

## Bản ký hiệu đô la — lựa chọn mới

Theo phản hồi chủ sản phẩm: bỏ khối tròn/mặt trắng, chuyển thành chính ký hiệu `$` hồng tím với mắt liếc, lông mày nghịch và nụ cười lệch. Hình được dựng bằng path, không phụ thuộc font.

- `/illustrations/dollar-mascot.svg`: bản tĩnh, 128×128 viewBox.
- `/illustrations/dollar-mascot-thinking.svg`: xoay lật 360° như đồng xu, nhún nhẹ, nháy mắt và ba chấm chạy; 224×128 viewBox, nền trong suốt, tự dừng khi `prefers-reduced-motion: reduce`.
- `/illustrations/mascot-preview.html` hiện hiển thị bản đô la này. Ở kích thước nhỏ có thể dùng ảnh động 112×64 hoặc 84×48; avatar tĩnh 48×48.

Đã kiểm tra chuyển động xoay và chế độ giảm chuyển động trong Chrome. Các phương án trước vẫn được giữ riêng để đối chiếu.

## Bản đô la hoạt hình (cartoon)

- `/illustrations/dollar-mascot-cartoon.png`: PNG RGBA 1254×1254, nền trong suốt; dấu `$` magenta có mắt to, biểu cảm tinh nghịch, găng tay trắng và giày tím. Minh họa 2D cartoon tạo bằng imagegen, giữ nguyên pixel/alpha bản gốc.
- `/illustrations/dollar-mascot-cartoon-thinking.svg`: bọc PNG gốc bằng SVG tự chứa (data URI) để xoay như đồng xu, nhún và chạy ba chấm. Không cần tải tài nguyên ngoài; hỗ trợ giảm chuyển động. 224×128 viewBox, gợi ý hiển thị 112×64 hoặc 84×48.
- Demo `/illustrations/mascot-preview.html` đang hiển thị lựa chọn cartoon mới nhất. Các bản trước giữ nguyên file riêng.

## Tư thế suy nghĩ + xoay tròn thực sự

- `/illustrations/dollar-mascot-thoughtful.png`: chỉnh biểu cảm bằng imagegen, giữ phong cách/nhận diện; tay chống cằm, tay đỡ khuỷu, mắt nhìn lên, miệng nhỏ và chân đứng gọn. PNG gốc RGBA nền trong suốt.
- `/illustrations/dollar-mascot-thoughtful-thinking.svg`: 256×160 viewBox, khung đủ chỗ xoay; dùng `rotate(0deg)` → `rotate(360deg)` quanh tâm, không dùng rotateY/rotateX/scaleX. Giữ dáng suy nghĩ một nhịp rồi xoay tròn, ba chấm tiếp tục chạy. Gợi ý hiển thị 128×80 hoặc 96×60.
- Demo hiện chọn bộ thoughtful này. Đã kiểm tra ảnh giải mã được, ma trận chuyển động là quay 2D có determinant=1 (không phản chiếu), và chế độ giảm chuyển động dừng animation.

## GIF suy nghĩ — bản dùng hiện tại, không xoay

File chính: `/illustrations/dollar-mascot-thinking.gif` — GIF thật nền trong suốt, 256×256, 60 frame × 50ms = 3 giây, lặp vô hạn. Nhân vật giữ dáng chống cằm, nhìn lên, thỉnh thoảng chớp mắt; co ngón tay gõ cằm và nhấc mũi bàn chân theo hai nhịp, nhún lên xuống nhẹ 2px, ba chấm chạy phía dưới. Không quay/lật/phản chiếu ảnh.

Nguồn: PNG thoughtful mở mắt và `dollar-mascot-thoughtful-blink.png` (khung chớp mắt chỉnh bằng imagegen). Dựng/encode lại bằng `node scripts/qa/mascot-thinking-gif.mjs`: Canvas render từng frame, sharp encode GIF, không cần package mới. Script kiểm tra GIF nhiều frame/alpha/tổng thời lượng/lặp.

Preview hiện dùng GIF; `<picture>` chuyển sang PNG tĩnh nếu trình duyệt bật giảm chuyển động. Khi gắn vào chatbot, dùng GIF lúc busy và PNG thoughtful lúc bình thường. Những SVG xoay trước đó là phương án cũ.

### Bổ sung tay và chân

Khung `dollar-mascot-thoughtful-fidget.png` do imagegen chỉnh từ bản gốc: co ngón tay chạm cằm, chân phải nhấc mũi giày và hơi gập gối. Generator hòa chuyển giữa hai keyframe trong các khoảng riêng, giữ nguyên thân/mặt và không xoay. Blink ở cuối vòng. File GIF chính được cập nhật tại cùng URL, 60 frame/3 giây.

## Kích thước điện thoại

`/illustrations/dollar-mascot-thinking-mobile.gif`: 144×144 (Retina cho khung hiển thị 72×72 CSS px), nhỏ hơn bản demo trước 25%. Giữ 60 frame, vòng 3 giây, chớp mắt/cử động tay chân/ba chấm và nền trong suốt. Preview tự chọn file này và hiển thị 72px khi viewport ≤600px; desktop giữ 96px. Chế độ giảm chuyển động tiếp tục dùng PNG tĩnh.

## Mascot biểu tượng ngôi sao theo ảnh tham chiếu

Phương án ngôi sao dựa theo biểu tượng Modebt AI người dùng gửi. Bản hiện tại đã bỏ ô nền magenta, giữ ngôi sao lớn và hai sao nhỏ bốn cánh tím hồng pastel; không lấy nền ảnh chụp hoặc dòng chữ bên dưới, không thêm mặt/tay/chân.

- `/illustrations/modebt-ai-sparkle.gif`: GIF nền trong suốt 288×288, 60 frame/2,4 giây, lặp vô hạn; cụm sao lên xuống nhịp nhàng, sao chính sáng và hai sao nhỏ lấp lánh, kèm bốn tia sáng tím. Không xoay/lật. Các chu kỳ khớp nhau để vòng lặp mượt.
- `/illustrations/modebt-ai-sparkle.svg`: bản vector có animation CSS, hỗ trợ giảm chuyển động.
- `/illustrations/modebt-ai-sparkle.png`: hình tĩnh sao pastel dùng khi giảm chuyển động.
- `/illustrations/sparkle-mascot-preview.html`: demo riêng, hiển thị 72px trên điện thoại; phương án mascot đô la vẫn giữ nguyên.

Dựng lại bằng `node scripts/qa/mascot-sparkle-gif.mjs`, dùng SVG gốc + browser render và sharp encode. Đã kiểm tra GIF nhiều frame/alpha/tổng thời lượng, giảm chuyển động, ảnh tải được và preview không tràn ở 390px.

### Nâng độ nét và bỏ nền

Nguồn SVG không còn khối vuông hay màu nền, chỉ ba ngôi sao pastel viền tím mảnh và tia sáng tím. Render 288px (4× cho hiển thị mobile 72px), 25fps, bảng màu GIF 256 màu không dithering để giữ đường viền gọn. Đã kiểm tra độ trong suốt, 60 frame/2,4 giây và preview điện thoại; hiệu ứng vẫn tôn trọng giảm chuyển động.

### Pastel và hình dáng sao nhỏ

Cả ba sao dùng gradient tím hồng nhạt (hồng phấn → lavender → hồng tím). Hai sao nhỏ đổi sang bốn cánh thuôn có cạnh lõm, không còn hai thanh vuông giao nhau giống dấu cộng. Giữ viền mảnh, nền trong suốt, nhịp lên xuống và tia sáng tím của bản trước. Đã xuất lại SVG/PNG/GIF 288px và cập nhật preview điện thoại.
