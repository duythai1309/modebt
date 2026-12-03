# AI /ai — đồng bộ phiên và lịch sử

Worktree `~/so-no-sync`, nhánh `fix/ai-session-sync`; nối tiếp bản sửa của lead `8411e6a`.

## Đã sửa

- Lưu bền mã cuộc trò chuyện, mốc reset và reset đang chờ gửi. Reload khi API offline vẫn giữ cuộc mới; sự kiện online/focus/visibility/AppState active thử đồng bộ lại. Reset và lượt gửi lại giữ nguyên ID, không nhân đôi.
- Máy chủ trả thời gian `agent_turns.created_at` thật khi ghi/đọc, bỏ giờ do thiết bị gửi. Giữ thứ tự tới phần microsecond. Gắn `conversationId` để lượt đến muộn của cuộc cũ không lọt vào cuộc mới. Mốc reset được trả riêng, không mất khi nằm ngoài trang 50 lượt gần nhất.
- Chờ đối chiếu lịch sử trước khi hiện cache, tránh nháy cuộc cũ. Cả API và client lọc lượt `reset-*`/reply rỗng. Sidebar/drawer lấy cùng danh sách cuộc hiện tại.
- Chỉ yêu cầu AI thật bật Thinking; tải sổ, khôi phục lịch sử và xác nhận hành động không bật Thinking. Khi danh tính chưa sẵn sàng, ẩn lượt của tài khoản trước.
- Câu trả lời cuối cùng ghép vào snapshot hiện tại, thay đúng bản OCR nháp; không ghi đè tin từ máy khác. Focus trong lúc AI chạy được đồng bộ bù sau khi xong. Reset từ máy khác vô hiệu hóa câu trả lời đang chờ của cuộc cũ.
- Giữ draft khi focus và chỉ tự cuộn khi người dùng đang theo cuối hội thoại hoặc vừa gửi. Trạng thái hành động lấy từ máy chủ, không hạ kết quả đã ghi về pending do một lần đọc cũ.
- Thêm worker nghỉ ở `/ai/sw.js`: tiếp quản rồi unregister, không intercept fetch và không ép reload. HTML vẫn `no-cache`, bundle có tên theo hash. Không đổi giao diện/wording ngoài phạm vi.

## Kiểm tra

Đã chạy `npm ci` riêng ở web và mobile, không dùng symlink node_modules hoặc `.env.local`.

| Kiểm tra | Kết quả |
|---|---|
| Web `npx tsc --noEmit -p .` | Đạt |
| Web `npx vitest run` | 510 đạt, 2 real-test không bật |
| Web `npx eslint .` | 0 lỗi; 7 cảnh báo có sẵn |
| Mobile `npx tsc --noEmit` | Đạt |
| Mobile `npx vitest run` | 191 đạt |
| Mobile `npx eslint .` | 0 lỗi; 6 cảnh báo có sẵn |
| `npm --prefix mobile run e2e -- --config playwright.ai.config.ts` | 27 đạt |

E2e chạy bản Expo mock dưới **`/ai` ở cổng 8095**, hai browser context độc lập **1440px và 390px**, dùng chung history/action server giả lập và chặn request ngoài localhost.

Các bài mới trong `mobile/e2e-ai/session-sync.spec.ts` kiểm tra nhắn hai chiều/đúng thứ tự/không trùng; đồng hồ lệch; reset truyền sang máy kia; focus giữ draft và vị trí đọc trên hội thoại dài khi có tin mới; pending AI qua background; reset offline qua reload/online; xác nhận chỉ một lần; đổi tài khoản; không nháy cache cũ; thay worker cache cũ không reload draft.

Unit bổ sung trong `agent-session.test.ts`, `history-text.test.ts`, `pwa-export.test.ts` và web `history.test.ts` kiểm tra thêm reset đến giữa request/sync, snapshot được ghép khi AI đang chờ, che trạng thái tài khoản cũ, microsecond, reset ngoài trang lịch sử và timestamp server khi retry.

Không phát hiện flaky trong lượt kiểm tra cuối. Bài plan có guard hard-code cổng 8086 đã được sửa theo cổng mock cấu hình. Hai real-test `tone-real.test.ts` và `moni-similarity.test.ts` chủ động không bật `REAL_TONE`/`REAL_SIM`, đúng giới hạn chỉ mock.

## Giới hạn và bàn giao

- Không thêm/apply migration, không gọi OpenAI/Supabase thật, không merge/deploy, không ghi đè bản production `public/ai`. Lead cần xuất lại PWA từ mã nguồn này khi duyệt phát hành.
- Kiểm tra bằng Chrome giả lập; chưa xác thực khóa màn hình/OS thu hồi tiến trình trên iPhone thật. Offline e2e chặn API history trong khi shell đã tải; việc mở shell lần đầu khi mất toàn bộ mạng phụ thuộc khả năng cache sẵn của trình duyệt.
- Hai reset offline từ hai máy được phân xử theo thứ tự máy chủ nhận, không tin đồng hồ thiết bị. Client cũ chưa có `conversationId` chỉ lọc được theo mốc server; cần tải bundle mới để chặn chắc chắn mọi câu trả lời cũ đến muộn. Worker nghỉ hỗ trợ worker cũ dùng URL `/ai/sw.js` và không tự reload trang đang soạn tin.
