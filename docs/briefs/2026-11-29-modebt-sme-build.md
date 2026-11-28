# Brief: code bản Modebt SME (phải thu + phải trả) rồi deploy (2026-11-29)

Nguồn thiết kế đã chốt: canvas https://claude.ai/artifact/NQn683T27Ebxb5d7FEz7Yf, bản sao trong repo ở `design/canvas/`:
- `design/canvas/project/SME-*.dc.html` — 9 màn webapp (Sổ cuối ngày, Khách hàng, Nhà cung cấp, Ghi giao dịch, Nhắc thanh toán, Báo cáo thu và trả, Thông tin cửa hàng, Mở sổ, Bản đối chiếu của khách).
- Xem có ảnh: `python3 design/canvas/preview.py` rồi mở `design/canvas/preview/SME-Overview.html`.
- `design/canvas/BRIEF.md` — màu, font, từ ngữ (KHÔNG dùng "nợ" trên giao diện), dữ liệu mẫu, phần phải trả.
- Logo: `design/canvas/assets/modebt-cash-icon.svg`, `modebt-cash-logo.svg`.
PRD: https://claude.ai/artifact/GZ8ZWHWsmamnkbcwUXyWmb. Spec gốc: `docs/specs/2026-11-28-so-no-design.md`.

Hợp đồng chung `lib/contracts.ts` đã được lead mở rộng (đọc kỹ phần đầu file và danh sách endpoint):
- `PartyRole` = customer | supplier; `Customer.role`.
- `EntryKind` thêm `purchase` (nhập hàng chịu, tăng số cần trả) và `payout` (đã trả nhà cung cấp, giảm số cần trả). credit/payment chỉ cho customer; purchase/payout chỉ cho supplier.
- `Entry.dueDate` (chỉ purchase), `CustomerSummary.nextDue`, `DueItem`, `PayableDue`, `Reports`.
- `GET /api/customers?role=supplier&sort=due`, `GET /api/reports -> Reports`.
Không sửa contract; cần đổi thì ghi đề xuất vào báo cáo.

Global: Next.js 16 (đọc `node_modules/next/dist/docs` trước khi viết route/page), tiền là số nguyên VND, tiếng Việt, chữ ≥ 16px, nút ≥ 44px, chạy tốt ở 390px và 1440px. Tên sản phẩm **Modebt**. Mỗi task commit riêng; cuối cùng `npm test`, `npx tsc --noEmit`, `npm run lint` sạch.

## Track A — backend (worktree ~/so-no-a, branch track-a, cổng 3102)
1. Migration `supabase/migrations/20261129000003_payables.sql` (KHÔNG tự apply, lead apply):
   - `customers.role text not null default 'customer' check (role in ('customer','supplier'))`.
   - `entries.kind` check thêm 'purchase','payout'; `entries.due_date date` (null được); check `due_date is null or kind = 'purchase'`.
   - Cập nhật `reset_seed_shop` để nhận tên tiệm mẫu mới "Tạp hóa Phú Lộc" (giữ tương thích tên cũ nếu dễ).
2. `lib/core/ledger.ts`: dấu theo kind (credit, purchase cộng; payment, payout trừ); `dueSchedule(entries, now)` → `DueItem[]` (trừ payout vào kỳ hạn sớm nhất trước, FIFO); test đầy đủ (gồm lô trả một phần như "Thành Công 1.200.000đ: 600.000đ hạn 01/12, 600.000đ hạn 13/12").
3. Row mapping + API: role, dueDate; kiểm tra kind hợp với role (400 nếu sai); `?role=` và `sort=due`; summaries có `nextDue` cho supplier; `GET /api/reports` trả `Reports` (totalPayable, dueWithin7Days, payableSchedule); nhắc thanh toán và trang đối chiếu chỉ cho customer (supplier → 400/404).
4. Dữ liệu mẫu (`lib/server/demo-data.ts`, `scripts/seed.ts`, `/api/demo/seed`): theo `design/canvas/BRIEF.md` — Tạp hóa Phú Lộc; 6 khách là doanh nghiệp (Quán cà phê Góc Phố 330.000đ, Tiệm sửa xe 24h 220.000đ, Quán cơm Bình Dân 70.000đ, Tiệm bánh Ngọt Ngào 60.000đ, Văn phòng phẩm Sao Việt 50.000đ, Nhà sách Tri Thức 0đ; tuổi nợ 190/240/300 nghìn) và 4 nhà cung cấp (Đại lý nước giải khát Thành Công 1.200.000đ chia 2 kỳ 01/12 và 13/12, Nhà phân phối mì Sao Mai 850.000đ hạn 05/12, Gạo Đồng Xanh 600.000đ hạn 12/12, Dầu ăn Phương Nam 0đ). Ngày tính tương đối theo `now` để luôn đúng "còn 3 ngày", "còn 7 ngày".
5. AI parse: hiểu "nhập …", "lấy hàng của đại lý …" → purchase (kèm "hẹn 15 ngày" → dueDate); "trả đại lý/nhà cung cấp …" → payout; fallback luật tương ứng; test.
6. Viết `docs/track-a-report.md` (mục mới).

## Track B — giao diện (worktree ~/so-no-b, branch track-b, cổng 3101, mock mode)
1. Làm lại giao diện app theo đúng 9 màn SME (bố cục máy tính có thanh menu tím đậm bên trái; dưới ~840px xếp lại cho điện thoại như artboard). Route: `/` Sổ cuối ngày, `/customers` + `/customers/[id]`, `/suppliers` + `/suppliers/[id]`, `/customers/[id]/remind`, `/reports`, `/settings`, `/s/[token]` bản đối chiếu của khách; hộp thoại ghi giao dịch có 3 loại (Khách mua chịu / Nhận tiền / Nhập hàng chịu + hạn trả 7/15/30 ngày/chọn ngày) và "Đã trả nhà cung cấp" trên sổ nhà cung cấp; màn Mở sổ cho sổ trống.
2. Đổi tên toàn app thành Modebt, logo mới (copy SVG vào `public/`, favicon), metadata; từ ngữ theo BRIEF (chưa thu, cần trả, mua chịu, nhập hàng chịu, ghi sổ, nhận tiền, nhắc thanh toán, quét mã bằng MoMo — không ghi "VietQR" trên giao diện).
3. Mock (`lib/client/mock.ts`, `lib/client/api.ts`): role, dueDate, suppliers, Reports mới, seed giống Track A. Giữ phiên ẩn danh (SessionGate), ghi giọng nói, hoàn tác, nhắc 24 giờ đã có.
4. Cập nhật e2e (mock) cho luồng chính: mở sổ mẫu → ghi khách mua chịu → nhập hàng chịu có hạn → xem Sổ cuối ngày có lịch trả → nhắc thanh toán → bản đối chiếu. Chụp ảnh 1440×900 và 390×844 vào `docs/screens/sme-*.png`.
5. Không sửa `lib/contracts.ts`, `lib/core/**`, `lib/server/**`, `app/api/**`, `supabase/**`. Viết `docs/track-b-report.md` (mục mới).

## Lead
Apply migration lên Supabase `fnqtafjddmcprmxnwvcu`, kiểm RLS, merge A rồi B, chạy thử với backend thật, deploy production project Vercel `so-no` (so-no-nu.vercel.app), kiểm tra, rồi báo người dùng.
