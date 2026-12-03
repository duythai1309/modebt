# Trợ lý nổi — vòng 2 (sau test thật 2026-12-03)

Nền: nhánh feat/page-assistant 43f5899 (đã gộp page-a + page-b). Mỗi track tạo nhánh mới từ đây.
Kết quả test thật: hiểu "khách này", ghi/nhắc/trả đúng đối tác, chống injection OK. Còn yếu:

1. "Số này nghĩa là gì / có đáng lo không" (trang báo cáo) và "Giải thích đoạn này" (selection "Quá hạn thu
   2.878.000đ" trên /so) → trả câu chung "Đây là thông tin từ sổ của bạn." / "Số liệu lấy thẳng từ sổ…".
   Nguyên nhân lead tìm được: verifiedWording (lib/server/ai/persona.ts) gạt câu model vì có số không có trong
   tool output (vd. %, chênh lệch) → rơi về reply mặc định của skill (lib/core/skills/index.ts:78).
2. suggestions lặp lại đúng câu vừa hỏi ("Khách này còn bao nhiêu?").
3. Trang chi tiết khách gửi summary cả danh sách 30 khách — thừa.
4. Mobile: chip "Đang xem" + "Trò chuyện mới" xuống 2 dòng ở header khung chat.

## Hợp đồng (lead): thêm vào PageContext, tùy chọn, đã commit
`window?: { viewport?: string ≤2000; dialog?: string ≤1500; focus?: string ≤200 }` — "ngữ cảnh cửa sổ" dạng chữ.
KHÔNG gửi ảnh chụp màn hình.

## Track A (Codex techday-ux) — ~/so-no-page-a2, nhánh page-a2
- Câu giải thích/ý nghĩa/đánh giá ("nghĩa là gì", "có sao không", "đáng lo", "giải thích đoạn này", "vì sao"):
  code tính số phái sinh (tỉ lệ quá hạn/phải thu, phải thu − phải trả, tỉ trọng aging, so kỳ trước nếu có) và
  đưa vào outputs làm bằng chứng cho money guard; nếu model vẫn bị gạt → reply mẫu giải thích có số thật
  (không phải câu chung). Selection có số → đối chiếu với sổ (đúng/khác) rồi giải thích.
- Dùng pageContext.window (viewport/dialog/focus) như dữ liệu tham khảo, cùng luật chống injection.
- suggestions: bỏ câu trùng (normalizeVi) với câu người dùng vừa hỏi; ưu tiên gợi ý bước tiếp theo.
- Test vitest mock cho mọi điểm trên (gồm: câu giải thích không còn rơi về câu chung; % sai vẫn bị gạt).

## Track B (Codex ux-b) — ~/so-no-page-b2, nhánh page-b2
- Gửi pageContext.window: viewport = chữ trong <main> đang nằm trong màn hình (IntersectionObserver/
  getBoundingClientRect), dialog = chữ của dialog/sheet đang mở (trừ chính khung Moni), focus = nhãn ô đang chọn.
  Che SĐT như cũ, bỏ input/nút.
- Trang chi tiết khách/NCC: summary chỉ còn đối tác đang xem (+ lịch sử gần đây đang hiển thị), không gửi danh sách 30 khách.
- Mobile 390px: header khung chat gọn 1 dòng (chip co lại/ellipsis).
- Test unit + Playwright mock: window.viewport chỉ chứa phần đang thấy, dialog đang mở được gửi, summary chi tiết không có danh sách.

Chung: chỉ test mock, không key thật, không merge/deploy. Báo cáo docs/page-assistant-<a2|b2>-report.md. Lead test thật sau.
