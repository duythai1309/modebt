# Entry sheets — 03/12/2026

Worktree `~/so-no-entry`, nhánh `feat/entry-sheets`, nền `11401fa`.

## Đã đổi

- Ba màn riêng **Khách mua chịu / Khách trả nợ / Nhập hàng trả sau**, không có tab đổi loại bên trong. `EntrySheet.tsx` là các wrapper mỏng; `EntryForm.tsx` dùng chung validate, tính số dư, lưu và hạn trả. Giữ luồng **Đã trả nhà cung cấp** cho các nút hiện có.
- `AppShell.tsx` + `LedgerActions.tsx`: nút chung và phím **N** mở ba lựa chọn lớn, mỗi lựa chọn có câu giải thích. Các lời gọi `openEntry(kind, id)` mở thẳng đúng loại, giữ khách/NCC đang chọn.
- `QuickEntry.tsx` + `lib/client/entry-draft.ts`: **Nói thay gõ** ở ngay dưới tiêu đề, trước ô chọn khách/NCC; ví dụ theo từng màn. Kết quả điền lại form để kiểm tra và bấm xác nhận. Giữ số lượng món, cảnh báo, hạn trả nhập hàng; không tự ghi, không tự đổi loại, không tự tạo đối tác. Tên trùng phải chọn lại.
- `entry.css`: nút giọng nói 56px, lựa chọn loại 88px; giảm chip dư khi đã chọn đối tác, giữ nút thêm mới. Nút tăng tiền và chọn hạn trả gọn trên điện thoại; vẫn đọc được số dư trước nút lưu. Enter/Esc, hoàn tác và chặn quyền viewer được giữ.

## Ảnh mock

| Màn | Desktop 1440px | Mobile 390px |
| --- | --- | --- |
| Khách mua chịu | [Ảnh](screens/entry-credit-1440.png) | [Ảnh](screens/entry-credit-390.png) |
| Khách trả nợ | [Ảnh](screens/entry-payment-1440.png) | [Ảnh](screens/entry-payment-390.png) |
| Nhập hàng trả sau | [Ảnh](screens/entry-purchase-1440.png) | [Ảnh](screens/entry-purchase-390.png) |

## Kiểm tra (Claude hoàn tất sau khi Codex hết token, đã rút gọn test)

- Test e2e mới chỉ còn 5 ca/viewport: mỗi màn một ca (mở, giọng nói ở trên cùng, xem trước, lưu, hoàn tác), một ca giọng nói (Khách mua chịu), một ca mở đúng màn từ danh sách và chi tiết đối tác. Bỏ ca "sai loại" vì unit test `entry-draft` đã kiểm tra. Test quyền viewer còn 1 ca thay cho 4.
- `npx tsc --noEmit -p .`: đạt. `npx vitest run`: 525 đạt, 2 bỏ qua.
- E2E `entry-sheets`, `main-flow`, `ux-a` (1440 + 390): 26/26 đạt.

Chỉ dùng mock tại cổng **3170**, bỏ các biến key thật khỏi môi trường, không có `.env.local`. Nhận dạng giọng nói dùng fake hoặc câu gõ vào luồng mock; chưa thử microphone/API thật. Không đổi API/contract, không merge, không deploy.
