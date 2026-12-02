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
