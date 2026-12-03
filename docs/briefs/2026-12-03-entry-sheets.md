# Brief: tách "Ghi giao dịch tại quầy" thành 3 màn riêng + đưa "Nói thay gõ" lên đầu

Worktree `~/so-no-entry`, nhánh `feat/entry-sheets` (từ main 11401fa). Không merge, không deploy, không đụng `~/so-no` hay worktree khác.
Ảnh hiện tại: `docs/briefs/2026-12-03-entry-sheet-current.png`.

## Hiện trạng
- `components/customer/EntrySheet.tsx` (web, mở qua `LedgerActionsProvider` trong `components/LedgerActions.tsx`, `openEntry(kind, id)`): một sheet "Ghi giao dịch tại quầy" có 3 tab Khách mua chịu / Khách trả nợ / Nhập hàng trả sau dùng chung một form.
- Nút "Nói thay gõ" nằm cuối form, cạnh "Esc đóng".

## Yêu cầu của chủ sản phẩm
1. **Làm riêng cho từng loại**: Khách mua chịu, Khách trả nợ, Nhập hàng trả sau là 3 màn/sheet riêng, mỗi màn có tiêu đề riêng (vd "Khách mua chịu"), không còn thanh tab chuyển loại bên trong. Mỗi màn chỉ hiện trường và nút hợp với loại đó, chữ trên nút xác nhận đúng loại:
   - Khách mua chịu: chọn khách, số tiền mua chịu, hẹn ngày thanh toán (nếu hiện có), ghi chú; xem trước "Còn phải thu".
   - Khách trả nợ: chọn khách (hiện "Chưa thanh toán …"), số tiền nhận, nút "Nhận đủ …", ghi chú; xem trước số còn lại.
   - Nhập hàng trả sau: chọn **nhà cung cấp**, số tiền nhập, hạn trả, ghi chú; xem trước "Còn phải trả".
   Những chỗ đang mở sheet (`openEntry(kind)`, `openQuick`, AppShell, DueLists, Overview, PartyBook…) phải mở đúng màn của loại tương ứng. Chỗ nào trước đây là một nút chung "Ghi giao dịch" thì đổi thành 3 nút/lựa chọn rõ ràng cho 3 loại (giữ gọn, người lớn tuổi dễ bấm, chạm ≥44px).
2. **"Nói thay gõ" lên đầu** mỗi màn: nút lớn, nổi bật ngay dưới tiêu đề, trước ô chọn khách. Nói xong thì điền sẵn khách/số tiền như hiện tại, vẫn phải bấm xác nhận mới ghi.

Tách component cho dễ đọc (vd phần dùng chung + 3 màn mỏng), không nhân bản logic tính tiền/validate. Giữ nguyên API, wording đang dùng ("Khách trả nợ", "Nhập hàng trả sau"…), phím tắt Enter/Esc, quyền viewer không ghi được.

## Kiểm tra
- Cập nhật/viết unit + e2e web **mock** (`NEXT_PUBLIC_MOCK=1`, cổng 3170) cho cả 3 màn: mở đúng màn từ từng chỗ gọi, ghi được, nút "Nói thay gõ" nằm trên cùng, desktop 1440 và mobile 390. Chụp ảnh 3 màn (390 và 1440) vào `docs/screens/entry-*.png`.
- `npx tsc --noEmit -p .`, `npx eslint .`, `npx vitest run`, e2e liên quan: xanh (ghi rõ test flaky có sẵn).
- Không dùng API key thật, không copy `.env.local`. Chạy `npm ci` trong worktree (node_modules symlink làm hỏng Turbopack).
- Commit trên nhánh, báo cáo ngắn `docs/entry-sheets-report.md` (đã đổi gì, ảnh, test).
