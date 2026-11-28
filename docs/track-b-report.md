# Track B — báo cáo bàn giao

Ngày: 28/11/2026. Worktree `/Users/phamduythai/so-no-b`, branch `track-b`.
Hoàn tất B1 → B9, commit riêng từng task. Chỉ chạy chế độ mock, cổng 3101.
Không sửa `lib/contracts.ts`, `lib/core/**`, `lib/server/**`, `app/api/**`.

## Các màn hình và luồng đã làm

- B1: client đủ endpoint có kiểu dữ liệu theo contract, ApiError; mock 6 khách; Amount, RiskBadge, MoneyInput có chip cộng tiền, Sheet có focus trap bằng dialog; nền giấy sáng, xanh lá, cam cho nợ.
- B2: `/login`: email OTP hai bước bằng Supabase browser client; mock có nút Vào bản thử.
- B3: `/`: tổng dư nợ dương, số khách rủi ro cao; tìm không dấu, sắp theo số nợ/tuổi nợ/rủi ro; thêm khách; trạng thái đang tải/lỗi/trống.
- B4: `/customers/[id]`: số dư, gọi điện, lịch sử theo ngày; ghi nợ/nhận tiền, món hàng và thời điểm; trả hết; hủy có lý do và ghi lại; hẹn trả; lấy/sao chép/thu hồi link.
- B5: ghi nhanh bằng chữ hoặc SpeechRecognition tiếng Việt, nhận kết quả tạm thời; sheet xác nhận khách/loại khoản/số tiền trước khi lưu, tạo khách mới khi cần; thông báo và hoàn tác bằng hủy.
- B6: `/customers/[id]/remind`: ba giọng, sửa lời nhắc; Zalo sao chép rồi mở liên kết, SMS, sao chép; gọi logReminder; hiển thị nhãn AI khi usedAi.
- B7: `/s/[token]`: tên tiệm/khách, số dư, lịch sử chỉ đọc, VietQR sinh từ payload; ngân hàng/tài khoản/tên chủ tài khoản/số tiền, nội dung chuyển khoản đọc từ trường EMV 62/08 nếu có. Metadata noindex. Chế độ thật fetch server với no-store; chế độ mock đọc store trong trình duyệt để dùng cùng dữ liệu chủ tiệm khi điều hướng nội bộ.
- B8: `/reports`: tổng nợ, ba nhóm tuổi nợ, danh sách ưu tiên; `/settings`: tên tiệm, ngân hàng, số tài khoản, tên chủ tài khoản viết hoa không dấu, đăng xuất; thanh điều hướng dưới.
- B9: kiểm thử trên Pixel 7 / Mobile Chrome và viewport 360px; ảnh chụp, kiểm tra lỗi JavaScript; bổ sung kiểm thử sửa sai, hẹn trả, chia sẻ và thu hồi.

Chữ cơ sở 16px; nút tối thiểu 44px; ô nhập tối thiểu 48px. Dùng system font hỗ trợ tiếng Việt và formatVnd/formatDay có sẵn. Dynamic params được await trong Suspense theo tài liệu Next.js 16 cài tại repo, tương thích cacheComponents/partialPrefetching hiện có.

## Kiểm tra cuối

| Lệnh | Kết quả |
| --- | --- |
| `npx tsc --noEmit` | Đạt, exit 0 |
| `npm run lint` | Đạt, 0 lỗi / 0 cảnh báo |
| `npm test` | 3/3 kiểm thử mock đạt |
| `npm run e2e` | 4/4 đạt, lần cuối 14,3 giây |
| `git diff --check` | Đạt |

B1 đã chạy test trước khi có mock.ts và thấy lỗi thiếu module; sau triển khai hai test gốc đạt. B9 bổ sung test giữ lịch sử hủy/ghi lại và thu hồi token.

Bốn ca E2E: thêm Chị Mai → nợ 50.000đ → trả 20.000đ → dư 30.000đ → nhắc Rõ ràng → xem QR; tìm không dấu/báo cáo/cài đặt/đăng xuất/link hết hạn ở 360px; xác nhận ghi nhanh và hoàn tác; sửa 185.000đ thành 150.000đ qua hủy + ghi lại, hẹn trả, xem sổ, thu hồi và tạo link mới. Các ca đều kiểm tra không có pageerror. Màn báo cáo 360px được kiểm tra không tràn ngang.

Playwright dùng Chrome đã cài (`channel: 'chrome'`) với cấu hình thiết bị Pixel 7 vì máy chưa có Chromium đúng phiên bản Playwright. Máy khác cần Chrome hoặc đổi channel để dùng Chromium do Playwright cài. Web server do Playwright khởi chạy và đóng sau kiểm thử; kết quả tạm trong `.next/playwright-results/`.
Vitest có cảnh báo cấu hình CommonJS/ESM từ vitest.config.ts của scaffold, không ảnh hưởng test.

## Ảnh chụp

Đường dẫn tương đối từ worktree; ảnh đã commit, có thể tạo lại bằng `npm run e2e`:

- [Trang chủ — Pixel 7](screens/home-mobile.png)
- [Sổ Chị Mai — Pixel 7](screens/customer-mobile.png)
- [Soạn nhắc — Pixel 7](screens/reminder-mobile.png)
- [Sổ công khai và QR — Pixel 7](screens/statement-mobile.png)
- [Báo cáo — 360px](screens/reports-360.png)
- [Cài đặt — 360px](screens/settings-360.png)
- [Đăng nhập — 360px](screens/login-360.png)

## Chạy thử và tích hợp

```sh
cd /Users/phamduythai/so-no-b
NEXT_PUBLIC_MOCK=1 npx next dev -p 3101
```

- Mock lưu trong bộ nhớ của trình duyệt, reset khi tải lại toàn trang/mở tab mới; dữ liệu/link mới hoạt động trong phiên điều hướng nội bộ. `/s/demo` luôn có dữ liệu mẫu ở phiên mới. Đây là mock để dựng UI, chưa dùng cho chia sẻ qua thiết bị khác.
- QR trong mock là payload mẫu có CRC `DEMO`, không dùng chuyển tiền thật. Số dư/tuổi nợ/rủi ro trong mock chỉ mô phỏng đơn giản; FIFO và thuật toán rủi ro thật thuộc Track A.
- Khi tích hợp: tắt NEXT_PUBLIC_MOCK; cấu hình NEXT_PUBLIC_APP_URL và hai biến Supabase công khai như .env.example; thay import BANKS từ lib/client/banks.ts sang lib/core/vietqr.ts khi Track A đã merge và xác nhận hình dạng `{bin, short}`.
- OTP thật, RLS, AI thật, quét VietQR bằng ứng dụng ngân hàng, nhận dạng giọng nói qua micro và mở Zalo/SMS trên thiết bị thật cần kiểm tra ở bước tích hợp; các phần đó không được xác thực bằng E2E mock này.
- Không đề xuất thay đổi contract. Mã QR đã chứa memo nên UI đọc từ payload thay vì thêm trường mới.

## Commit

| Task | Commit | Nội dung |
| --- | --- | --- |
| B1 | `23bc7ec` | typed API client with mock mode and UI primitives |
| B2 | `90a895e` | login page |
| B3 | `8ca7d97` | home with totals, search, sorting |
| B4 | `8d93082` | customer ledger page with entries, void and promises |
| B5 | `c5706b3` | voice/text quick entry with confirmation |
| B6 | `4506b09` | reminder composer with share buttons |
| B7 | `892fdcf` | public customer statement with VietQR |
| B8 | `c53f2f7` | reports and settings |
| B9 | `796a610` | e2e main flow in mock mode; sửa các vấn đề phát hiện khi kiểm thử Next.js 16 và lint |
