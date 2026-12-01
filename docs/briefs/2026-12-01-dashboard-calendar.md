# Brief vòng 6: Dashboard chính + Lịch thu/trả (2026-12-01)

Yêu cầu người dùng: trang tổng quan chính phải cho thấy ngay (1) các khoản đang chưa thu / phải trả, (2) ai cần thu tiền, (3) mình phải trả ai, và (4) **một lịch kiểu Google Calendar** để nhìn là biết sắp tới ai sẽ thanh toán cho mình và mình phải trả cho ai.

Dữ liệu đã có, KHÔNG cần migration:
- Phải thu có ngày: `Promise_` (lời hẹn của khách, `dueDate`, `status` open/kept/missed).
- Phải trả có ngày: `purchase.dueDate` → `DueItem` / `PayableDue` (phần chưa trả, FIFO payouts, đã có ở `Reports.payableSchedule`).
- Khách còn số dư nhưng chưa hẹn ngày → không lên lịch, hiện trong danh sách "Cần thu" với nhãn "Chưa hẹn ngày".

Từ ngữ: giữ quy tắc sản phẩm — **không dùng chữ "nợ"/"trả nợ"** trên UI; dùng "chưa thu", "khách hẹn trả", "cần trả", "đến hạn", "quá hạn". Tiền VND làm tròn bằng code (`formatVnd`), không để AI tính. Chữ ≥ 16px, chạm ≥ 44px, chạy tốt ở 390px và 1440px. Múi giờ Asia/Ho_Chi_Minh cho mọi phép tính ngày. Mỗi task commit riêng; test/tsc/lint sạch. Không deploy, không apply migration.

## Contract (Track A thêm vào `lib/contracts.ts` mục "round 6" ĐÚNG như dưới; Track B chép sang `mobile/shared/contracts.ts`)

```ts
// ---- Round 6: dashboard + lịch thu/trả ----
// GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD  (cookie hoặc Bearer; to - from ≤ 62 ngày) -> CalendarResponse
export type CalendarEventKind = "collect" | "pay"; // collect = khách hẹn trả mình; pay = mình cần trả nhà cung cấp
export type CalendarEvent = {
  id: string;            // "promise:<id>" | "due:<supplierId>:<dueDate>"
  kind: CalendarEventKind;
  date: string;          // YYYY-MM-DD
  partyId: string;
  partyName: string;
  amount: number;        // collect: số tiền hẹn (≤ số dư hiện tại); pay: phần chưa trả của hạn đó
  status: "upcoming" | "today" | "overdue"; // so với hôm nay (VN). Quá hạn = date < hôm nay và vẫn chưa xong
};
export type CalendarResponse = {
  from: string; to: string;
  events: CalendarEvent[];          // trong [from, to], sắp theo date rồi kind ("collect" trước)
  overdue: CalendarEvent[];         // MỌI sự kiện quá hạn trước `from` (để luôn thấy), mới nhất trước
  totals: { collect: number; pay: number }; // tổng amount của events (không gồm overdue)
};
// Quy tắc: collect lấy Promise_ status "open" (và "missed" nhưng khách vẫn còn số dư > 0 → status "overdue").
// pay lấy từ cùng hàm tính payableSchedule (không viết lại FIFO).

// Reports thêm (không phá field cũ):
//   collectWithin7Days: number;     // tổng lời hẹn open trong 7 ngày tới (gồm hôm nay)
//   overdueCollect: number;         // tổng lời hẹn quá hạn còn số dư
//   overduePay: number;             // tổng phần phải trả đã quá hạn
```

## Thiết kế dashboard (chung cho web và iPhone)

Thứ tự từ trên xuống:
1. **4 ô số**: Chưa thu (tổng phải thu) · Cần trả (tổng phải trả) · Khách hẹn trả 7 ngày tới · Đến hạn trả 7 ngày tới. Ô có quá hạn hiện thêm dòng đỏ "Quá hạn: X đ".
2. **Hai cột "Cần thu" | "Cần trả"** (iPhone: 2 tab gạch chân trong 1 thẻ). Mỗi dòng: tên, số tiền, ngày hẹn/đến hạn gần nhất ("Hôm nay", "Còn 3 ngày", "Quá hạn 5 ngày", "Chưa hẹn ngày"), nút nhanh (Cần thu: Nhắc / Nhận tiền; Cần trả: Đã trả). Quá hạn lên đầu, rồi ngày gần nhất, rồi số tiền. Hiện 5 dòng + "Xem tất cả" → /customers hoặc /suppliers.
3. **Lịch thu/trả** kiểu Google Calendar:
   - Thanh trên: ‹ Hôm nay › + tên tháng ("Tháng 12, 2026") + chuyển chế độ **Tháng / Tuần / Lịch trình** (iPhone: Tháng / Lịch trình).
   - Tháng: lưới 7 cột bắt đầu Thứ Hai (T2…CN), ô hôm nay có vòng tròn màu chính. Mỗi ngày tối đa 2 chip "Tên · số tiền rút gọn" (1,2tr), còn lại "+3 khác". Chip **xanh lá = khách hẹn trả (thu)**, **cam/đỏ = cần trả nhà cung cấp**, viền đỏ đậm + icon ! = quá hạn. Có chú thích màu.
   - Tuần: 7 cột, mỗi cột liệt kê đủ sự kiện của ngày.
   - Lịch trình: danh sách theo ngày ("Thứ Tư, 03/12"), gồm khối "Quá hạn" ở đầu.
   - Bấm 1 ngày → bảng bên (web) / bottom sheet (iPhone) liệt kê sự kiện ngày đó, mỗi dòng có tổng thu/trả của ngày và nút mở hồ sơ đối tác + hành động nhanh (Nhắc / Nhận tiền / Đã trả).
   - Bộ lọc: Tất cả · Chỉ thu · Chỉ trả.
   - Trạng thái trống: "Chưa có lời hẹn hay hạn trả nào trong tháng này" + nút "Ghi lời hẹn".
4. Giữ phần đang có còn giá trị (Incoming, Aging) xuống dưới lịch; bỏ trùng lặp (ScheduleCard/ContactsCard được thay bằng mục 2).

## Track A — backend + web (~/so-no-a, branch track-a, `git reset --hard main` trước) — pane w17:p2
Lưu ý: 2 commit đăng nhập SĐT cũ đã được lead giữ ở nhánh `phone-login`, reset an toàn.
1. Contract round 6 như trên + `lib/core/calendar.ts` thuần (`buildCalendar({ promises, customers, payableSchedule, from, to, today })`) + test đủ nhánh: hẹn hôm nay, quá hạn trước `from`, missed nhưng đã trả hết (không hiện), nhiều hạn trả cùng ngày, khoảng > 62 ngày → 400, ranh giới múi giờ VN 23:30.
2. `GET /api/calendar` (cookie + Bearer) + 3 field mới trong `/api/reports`. Mock client (`NEXT_PUBLIC_MOCK=1`) trả lịch có đủ: hôm nay, quá hạn, tuần tới, tháng sau.
3. Web `/so`: dựng dashboard theo thiết kế trên (component `components/sme/DueCalendar.tsx` + `DueLists.tsx`). Tự viết lưới lịch, không thêm thư viện lịch. Bàn phím: mũi tên di chuyển ngày, Enter mở ngày.
4. e2e (Desktop + Mobile mock): thấy 4 ô số, chip thu và chip trả đúng màu ở đúng ngày, chuyển tháng, bấm ngày mở danh sách, lọc "Chỉ trả". Chụp `docs/screens/r6-dashboard-*.png` (1440 + 390).
5. Không sửa `mobile/`. Báo cáo ngắn `docs/track-a-report.md` mục "Vòng 6".

## Track B — iPhone (~/so-no-b, branch track-b, `git reset --hard main` trước) — pane w17:p3
1. Chép contract round 6 sang `mobile/shared/contracts.ts`; API client `getCalendar(from, to)`; mock trả cùng bộ dữ liệu như Track A.
2. Màn Tổng quan (`mobile/src/app/index.tsx`): 4 ô số (lưới 2×2), thẻ "Cần thu / Cần trả" 2 tab, lịch tháng gọn (chấm màu dưới số ngày: xanh = thu, cam = trả, đỏ = quá hạn; chạm ngày → bottom sheet danh sách) + chế độ Lịch trình. Vuốt trái/phải đổi tháng. Không thêm thư viện lịch nặng (tự dựng bằng View).
3. `due-alerts` dùng lại dữ liệu lịch (khối Quá hạn + 7 ngày tới) thay vì tính riêng.
4. Test đơn vị (gom ngày, chuyển tháng, nhãn "Còn N ngày/Quá hạn N ngày"). Chụp `docs/screens/iphone-r6-*.png`. Chỉ sửa `mobile/` (+ docs).

## Lead
Review, merge track-a rồi track-b, chạy thử với Supabase thật (demo shop), hỏi người dùng trước khi deploy và build lại app iPhone.
