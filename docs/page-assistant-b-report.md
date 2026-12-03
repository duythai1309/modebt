# Track B — Trợ lý AI nổi theo trang

Worktree: `/Users/phamduythai/so-no-page-b` · nhánh `page-b` · gốc `87e116a`.

## Đã làm

- Gắn Moni vào AppShell bằng lớp nổi độc lập: nút góc phải, panel desktop khoảng 410px, bottom sheet mobile. Không đổi grid, kích thước hay thứ tự nội dung các trang; không đè nút ghi nhanh ở sidebar. Dùng avatar Moni đang có trong `/ai`, font MoMo và chữ chat 17px.
- Hiện ở Tổng quan, Khách hàng/chi tiết, Nhà cung cấp/chi tiết, Cài đặt, Hỏi AI. Không hiện ở trang công khai `/s/*`, `/login`, `/join`, `/ai` và landing.
- `usePageContext()` cho phép đăng ký dữ liệu theo trang, có scope phần tử để bỏ qua các trang Next giữ lại nhưng đã ẩn. Tổng quan đăng ký các số đang hiển thị và tab/ngày/bộ lọc; PartyBook đăng ký bộ lọc, cách sắp xếp, danh sách và số dư đối tác hiện tại. Các trang còn lại dùng ánh xạ route/title, tab đang chọn và fallback trích chữ trong main.
- Mỗi lần gửi đọc lại route thực tế, bao gồm URL PartyBook đổi tại chỗ bằng pushState. Gửi `kind`, `partyId` UUID ở trang chi tiết, `view`, `summary` tối đa 4.000 ký tự; selection tối đa 500 ký tự. Bỏ chữ ẩn, input, textarea, select, button, script/style; che số điện thoại Việt Nam, giữ ba số cuối, cả trong dữ liệu đăng ký/title/view/selection.
- Chip “Đang xem…” bật/tắt gửi ngữ cảnh. Bôi đen chữ trong trang để mở “Hỏi Moni về đoạn này”. Nội dung selection là trường dữ liệu riêng, không ghép thành chỉ dẫn hệ thống.
- Gửi POST `/api/ai/agent`, tối đa 20 tin nhắn gần nhất. Hiện lời đáp bằng text, trạng thái đang xem sổ, gợi ý, lựa chọn và đề xuất. Chỉ POST confirm khi người dùng bấm Xác nhận; Huỷ gọi endpoint cancel. Thành công phát sự kiện `ledger-updated` để các query trang đọc lại dữ liệu.
- Đề xuất có candidates, bản draft, nhập nhiều dòng hoặc cần sửa mở liên kết sang `/ai`. Đề xuất đơn giản vẫn hiển thị số tiền/cảnh báo và có đường dẫn để sửa trong trợ lý đầy đủ. Tôn trọng quyền ghi và hạn xác nhận.
- Hội thoại/trạng thái đề xuất lưu sessionStorage trong tab, giữ khi chuyển trang/reload. Trò chuyện mới huỷ request đang chờ và bỏ kết quả về muộn. Lỗi có đường sửa câu hỏi rồi gửi lại.
- Ctrl/Cmd+K mở/đóng; giữ phím N và `/`. Native modal dialog, vòng Tab/Shift+Tab, Esc đóng và trả focus về nút mở; nhãn aria, log/status, tôn trọng giảm chuyển động.

## Kiểm tra

Đã chạy `npm ci` trực tiếp trong worktree; node_modules là thư mục riêng, không symlink. Không có `.env.local` trong worktree. Chỉ server mock cổng **3181**; suite mới chặn mạng ngoài localhost, chặn các endpoint AI chưa được mock và intercept rõ agent/confirm/cancel.

Các lệnh kiểm tra cuối:

```sh
npm run typecheck
npm run lint
npm test
PLAYWRIGHT_PORT=3181 npm run e2e -- e2e/page-assistant.spec.ts e2e/parties.spec.ts e2e/retired-pages.spec.ts
```

Kết quả cuối (mock):

- Typecheck: xanh.
- Lint: 0 lỗi; 7 cảnh báo có sẵn ở `eval/sim/client-image-bytes.mjs` và `lib/server/ai/agent-answer.test.ts`; không thêm cảnh báo mới.
- Unit web: **529 passed, 2 skipped** (hai suite real-AI chủ động không bật).
- E2E: **30 passed, 2 skipped**. Riêng widget **12/12 passed** trên desktop 1440px và mobile 390px. Hai bài skip là kiểm tra desktop 1440/1280 không chạy lặp trong project mobile; bản desktop đều xanh, giữ nguyên ngưỡng 60px.
- E2E mới kiểm tra đúng kind/partyId khi điều hướng và khi chọn đối tác tại chỗ; tắt ngữ cảnh; giữ hội thoại/reload; selection; Thinking/gợi ý; focus trap/Esc/phím tắt; confirm/cancel/sự kiện refresh; chuyển đề xuất phức tạp; lỗi và bỏ response cũ; DOM ẩn/nút/ô nhập bị bỏ, SĐT bị che, giới hạn 4.000 ký tự/20 tin nhắn. Kiểm tra bounding box main giữ nguyên khi mở panel và panel nằm trong viewport.
- Đã xem lại ảnh desktop và mobile; không đổi bố cục trang. `git diff --check` xanh.

Ảnh desktop 1440×900 và mobile 390×844:

- `docs/screens/page-assistant-desktop-closed.png`
- `docs/screens/page-assistant-desktop-chat.png`
- `docs/screens/page-assistant-desktop-proposal.png`
- `docs/screens/page-assistant-mobile-closed.png`
- `docs/screens/page-assistant-mobile-chat.png`
- `docs/screens/page-assistant-mobile-proposal.png`

## Giới hạn / lưu ý tích hợp

- Giữ nguyên các redirect đã có: `/cashflow`, `/reports`, `/import` → `/so`; `/customers/[id]/remind` → `/customers`. Widget đọc ngữ cảnh trang đích. Ánh xạ context cũng đã có cho các route này nếu được khôi phục sau này.
- Đây là UI Track B; kiểm tra money guard, chống prompt injection và quyền truy cập party thuộc backend Track A. Chưa chạy tích hợp với backend Track A hay dịch vụ thật.
- Liên kết `/ai` mở trợ lý đầy đủ; chưa chuyển hội thoại/đề xuất của widget sang app đó. Thẻ dữ liệu phong phú ngoài lựa chọn có liên kết xem trong `/ai`.
- E2E mobile là Chrome viewport 390px, chưa thử bàn phím trên thiết bị thật.
- Không sửa `lib/contracts.ts`, backend, mobile hay bundle `/ai`. Không dùng key thật, không gọi Supabase/OpenAI thật, không merge/deploy.
