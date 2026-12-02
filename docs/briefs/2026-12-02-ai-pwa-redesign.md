# Brief 2026-12-02 — Modebt AI (PWA /ai) thiết kế lại: đơn giản, kiểu app chat AI trên điện thoại

Chủ sản phẩm: "Thiết kế lại sao cho đơn giản, giống giao diện của Claude trên điện thoại. Tập trung UX/UI, thân thiện nhất có thể."

Code: `mobile/ai/` (AiApp.tsx, Voice.tsx, ActionCard.tsx, ResultCards.tsx, DocumentCard.tsx, InstallHint.tsx, theme.ts), hook `mobile/lib/agent-state`, `useVoiceCommand`. Bản PWA build ra `public/ai` (`cd mobile && npm run export:pwa`) — KHÔNG build/commit public/ai trong vòng này, lead làm khi chủ sản phẩm duyệt deploy.

## Cảm giác cần đạt (bám mẫu app chat AI tối giản trên điện thoại)
Lấy cảm hứng bố cục/nhịp, KHÔNG sao chép thương hiệu Claude (không logo, tên, biểu tượng ngôi sao cam, font riêng của Anthropic). Giữ thương hiệu Modebt (magenta) nhưng dùng tiết chế.

1. **Nền ấm trung tính, rất ít khung viền.** Một màn hình hội thoại. Không gradient lớn, không thẻ trang trí.
2. **Thanh trên tối giản:** trái = nút menu (mở ngăn kéo: tên tiệm, "Cuộc trò chuyện mới", vài câu đã hỏi gần đây nếu có, cài đặt / cài app), giữa = "Modebt AI" (nhỏ), phải = nút "Cuộc trò chuyện mới". Nút ≥44px.
3. **Màn trống (chưa hỏi gì):** lời chào giữa màn hình theo giờ ("Chào buổi chiều, <tên tiệm>") + 1 dòng phụ ngắn; bên dưới 3–4 gợi ý dạng chip/hàng gọn (ví dụ "Hôm nay cần thu ai?", "Ghi: chị Lan mua chịu 200k", "Chụp hóa đơn nhập hàng", "Tuần này lời bao nhiêu?"). Không nhồi số liệu/thẻ việc cần làm lên màn trống (nếu giữ "việc hôm nay" thì chỉ 1 dòng nhỏ có thể bấm).
4. **Tin nhắn:** người dùng = bong bóng bo tròn nền xám nhạt căn phải; AI = chữ thường không bong bóng, căn trái, cỡ chữ dễ đọc (≥16px), khoảng cách dòng thoáng. Trạng thái đang nghĩ = chấm/nhấp nháy nhẹ. Thẻ kết quả / thẻ xác nhận ghi sổ (ActionCard) nằm liền trong luồng, viền mảnh, nút Xác nhận / Hủy rõ ràng; số tiền theo màu ý nghĩa (thu xanh lá, trả đỏ/xanh dương như web).
5. **Ô soạn ở đáy (quan trọng nhất):** một ô bo tròn lớn nổi nhẹ, placeholder "Hỏi hoặc ghi sổ bằng lời…", bên trái nút "+" (mở menu: Chụp ảnh / Chọn ảnh), bên phải nút micro; khi có chữ thì micro đổi thành nút gửi (mũi tên tròn). Tự giãn nhiều dòng, dính bàn phím, tôn trọng safe-area. Ghi âm: overlay tối giản (sóng âm + Dừng/Hủy), không che mất ngữ cảnh.
6. **Ngăn kéo / lịch sử:** nếu chưa có lưu lịch sử hội thoại thì chỉ cần "Cuộc trò chuyện mới" + thông tin tiệm + hướng dẫn cài app; không bịa tính năng chưa có backend.
7. **InstallHint:** chuyển thành 1 dòng nhỏ có thể đóng hoặc nằm trong ngăn kéo, không chiếm màn chính.
8. **Tiếng Việt thân thiện, ngắn.** Tránh chữ "nợ/trả nợ" (dùng chưa thu, mua chịu, ghi sổ, thanh toán). Không còn tính năng nhắc khách trên web — không gợi ý "Nhắc …".
9. **A11y:** nhãn cho nút icon, tương phản AA, vùng bấm ≥44px, hỗ trợ VoiceOver (accessibilityRole/Label), không tràn ngang ở 360–430px; desktop (PWA mở trên máy tính) thì cột nội dung giữa ~720px.

## Giữ nguyên chức năng
Gửi chữ, giọng nói, ảnh (camera/thư viện), xác nhận/hủy hành động agent, thẻ tài liệu, thẻ kết quả, hoàn tác nếu đang có. Không đổi API/contract.

## Quy tắc test (BẮT BUỘC)
KHÔNG dùng API key thật của chủ sản phẩm: không chạy bản thật, không gọi OpenAI/Supabase, không eval. Chỉ `EXPO_PUBLIC_MOCK=1` (`npx playwright test -c playwright.ai.config.ts` từ thư mục mobile dùng bản mock), unit test `npm test` trong mobile, `npx tsc --noEmit` trong mobile.

## Báo lại
Commit hash, ảnh chụp 390×844 (màn trống, đang hội thoại có thẻ xác nhận, menu +, ngăn kéo, ghi âm) và 1280 desktop, kết quả test.
