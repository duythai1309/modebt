# Brief: AI /ai — phiên & lịch sử mượt giữa điện thoại và máy tính

Worktree: `~/so-no-sync`, nhánh `fix/ai-session-sync` (đã có commit 8411e6a của lead).
Không merge vào main, không deploy, không đụng `~/so-no` hay worktree khác.

## Lỗi người dùng báo (prod tomorrow.io.vn/ai)
1. Bấm "Trò chuyện mới", vào lại trang → bị đưa về cuộc trò chuyện cũ.
2. Đổi tab trình duyệt rồi quay lại tab AI → hiện hoạt ảnh "đang suy nghĩ", sau đó bị đưa về cuộc trò chuyện cũ.

## Nguyên nhân (lead đã tìm)
- `agent_turns` (migration 012) là log chỉ-ghi-thêm theo (shop,user), không có khái niệm "cuộc trò chuyện".
  `reset()` chỉ xoá bộ nhớ máy; `syncHistory()` lúc load/focus kéo lại 50 lượt gần nhất từ server và merge → cuộc cũ quay lại.
- `syncHistory()` bật `busy` → `AiApp` vẽ `<Thinking/>` khi `busy && turns.length`.

## Lead đã sửa (8411e6a, `mobile/lib/agent-session.ts` + 4 test mới)
- reset lưu mốc `since` (local) + gửi lượt đánh dấu `reset-<uuid>` (assistant, reply rỗng) qua `/api/ai/history`;
  sync chỉ giữ lượt có `createdAt >= since` mới nhất (từ bất kỳ thiết bị nào), bỏ lượt đánh dấu.
- sync nền không bật `busy`. reset giữa lúc sync không làm kẹt `syncing`.

## Việc của bạn
Mục tiêu: dùng song song điện thoại (PWA /ai, iPhone) và máy tính (web /ai ≥1024px) thật mượt. Rà soát + sửa + test kỹ:
1. Review lại bản sửa của lead (đúng/thiếu gì). Lưu ý lệch đồng hồ giữa 2 máy (createdAt do client đặt) — cân nhắc dùng `created_at` của server cho mốc reset nếu cần (server có thể trả `created_at` thật cho lượt `reset-*`).
2. Kịch bản phải chạy đúng (viết test cho từng cái):
   - Máy tính chat → điện thoại mở/focus lại thấy lượt mới (và ngược lại), không trùng, đúng thứ tự.
   - "Trò chuyện mới" trên máy A → máy B khi focus/reload cũng sang cuộc mới (không kéo cuộc cũ về).
   - Đổi tab / khoá màn hình / app về nền rồi quay lại: không hiện Thinking, không nhảy cuộn, không mất tin đang gõ.
   - Đang chờ AI trả lời mà đổi tab rồi quay lại: câu trả lời vẫn hiện đúng, không mất, không trùng.
   - Offline rồi online lại; reset khi offline (mốc phải lên server khi có mạng, kể cả sau reload — hiện `mark` chỉ giữ trong bộ nhớ).
   - Đề xuất (action) xác nhận ở máy A → máy B thấy trạng thái "đã ghi", không cho xác nhận lần 2.
   - Đăng nhập số điện thoại khác / đổi tài khoản: không lẫn lịch sử.
   - Drawer/sidebar "Đã hỏi trong cuộc này" chỉ hiện cuộc hiện tại.
3. Test: unit (vitest mobile + web), e2e Playwright **mock** cho /ai với 2 browser context giả lập 2 thiết bị dùng chung một mock history server (nếu mock hiện tại không chia sẻ được thì thêm mock route dùng chung), viewport 390px và 1440px.
4. Chạy: `cd mobile && npx tsc --noEmit && npx vitest run`; web `npx tsc --noEmit -p . && npx vitest run && npx eslint .`; e2e-ai mock. Tất cả xanh (ghi rõ test nào flaky có sẵn từ trước).
5. Commit trên `fix/ai-session-sync` (message rõ ràng), viết báo cáo ngắn `docs/ai-session-sync-report.md`: đã sửa gì, kịch bản nào đã test, còn rủi ro gì.

## Ràng buộc
- KHÔNG dùng API key thật (OpenAI/Supabase thật), không chạy server real-mode, không eval thật. Chỉ mock (`NEXT_PUBLIC_MOCK=1`, `EXPO_PUBLIC_MOCK=1`), không copy `.env.local`.
- Không thêm migration nếu không thật cần; nếu cần, chỉ viết file, KHÔNG apply, ghi vào báo cáo để lead xin phép.
- Chạy `npm ci` trong worktree (node_modules symlink làm hỏng Turbopack). Cổng dev mock: 3150 (web), 8095 (expo web) — đừng dùng 3100/3109/3140.
- Giữ chữ tiếng Việt hiện có; không đổi giao diện ngoài phạm vi.
