# Kiểm tra đồng bộ web và PWA

Nhánh `fix/web-refresh-pwa-e2e` xuất phát từ `8ccf1ec`. Đã chạy `npm ci` riêng ở thư mục gốc và `mobile`. Các bài kiểm tra dùng `NEXT_PUBLIC_MOCK=1` và `EXPO_PUBLIC_MOCK=1`.

- **#1.** Mọi trang dùng `useLedgerLoad` tải lại khi cửa sổ nhận focus hoặc tab chuyển sang visible. Hook gộp các sự kiện trong 150 ms cho từng truy vấn, bỏ qua sự kiện quay lại khi đang đọc và giữ dữ liệu hiện tại trong lúc chờ. Nếu người dùng ghi sổ trong lúc đọc, hook xếp một lần đọc tiếp theo để lấy thay đổi vừa ghi.
- **#4.** Fixture trên cổng 8096 xử lý riêng `/api/session`. Hai bài test micrô dùng cookie HTTP-only. Bài test reload bắt đầu với một phiên ẩn danh có sẵn, trả 401 cho yêu cầu kiểm tra cookie và xác minh Bearer token trên các yêu cầu dữ liệu sau đó. Bản export kiểm thử dùng HTTP với phản hồi do Playwright cung cấp để chạy luồng xác thực và MediaRecorder của ứng dụng. Đã cập nhật kỳ vọng manifest theo đường dẫn hiện hành `/ai`. Không phát hiện lỗi ứng dụng mới trong ba luồng PWA này.

| Kiểm tra | Kết quả |
|---|---|
| TypeScript và lint web/mobile | Cả bốn lệnh thành công. ESLint web còn 7 cảnh báo đã có trên bản gốc. |
| Unit web | 515 đạt, 2 bỏ qua theo cấu hình hiện có. |
| Unit mobile | 177 đạt. |
| E2E web trên cổng 3160 | 2/2 đạt trên cấu hình desktop và mobile. Hai browser context dùng chung một backend mock. B ghi thêm 85.000đ. Khi A quay lại, test giữ phản hồi để kiểm tra màn hình vẫn hiện 70.000đ, sau đó xác minh số dư tăng lên 155.000đ. Test phát sự kiện focus tường minh sau khi đưa tab ra trước trong Chrome headless. |
| E2E PWA trên cổng 8096 | 3/3 đạt trong Chrome. Đã kiểm tra phiên và hội thoại sau reload, thông báo khi từ chối micrô và tải bản ghi MediaRecorder lên endpoint phiên âm giả lập. |
