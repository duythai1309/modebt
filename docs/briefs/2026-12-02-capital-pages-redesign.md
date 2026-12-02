# Vòng 11 (Track C — Claude w17:p8) — Ô "Nguồn vốn" + thiết kế lại Tổng quan / Khách hàng / Nhà cung cấp

Người làm: **Claude ở pane w17:p8**, worktree `~/so-no-c` (nhánh `track-c`, tách từ main). Lead (Claude w17:p1) review + merge + deploy. Codex w17:p2/p3 đang làm vòng 10 (AI nhìn ảnh) ở `~/so-no-a`, `~/so-no-b` — đừng sửa `lib/server/ai/vision.ts`, `app/api/ai/scan`, `app/api/ai/agent/image`, `mobile/**`, `eval/**`.

## Bối cảnh dự án (đọc trước)
- Modebt: sổ phải thu/phải trả cho tiệm nhỏ. Next.js 16 (Turbopack, **đọc `node_modules/next/dist/docs/` trước khi dùng API Next**; xem `AGENTS.md`), Supabase (RLS theo `is_shop_member`), OpenAI. Prod `https://tomorrow.io.vn` (lead deploy, bạn KHÔNG deploy).
- Trang web: `/` (Tổng quan: `components/sme/OverviewPage.tsx` + `overview.css`, `OverviewInsights.tsx` + `insights.css`, `TodoPanel.tsx`), `/customers` và `/suppliers` (`components/sme/PartyBook.tsx` + `party.css`), UI kit `components/sme/ui/Panel.tsx` (Panel, Kpi, Sparkline, SplitBar, Donut, RankBars, PageHead) + `ui.css`, `Balanced.tsx` + `balanced.css`.
- Contract dùng chung: `lib/contracts.ts` (thêm mục "Round 11 — Nguồn vốn" ở cuối; mobile có bản sao `mobile/shared/contracts.ts` — chạy `cd mobile && npm run sync:shared` sau khi sửa contract, KHÔNG sửa code mobile khác).
- Ngăn kéo tiền hiện có: `GET/PUT /api/cash` (`CashDrawer`: cash, bank, reserveForSuppliers, shortfall…, bảng `cash_snapshots`).

## Quy tắc bắt buộc
- Không dùng chữ "nợ" trong UI, TRỪ các nhãn người dùng đã chọn: "Nợ quá hạn". Dùng "Phải thu" / "Phải trả" cho hai chiều tiền.
- Nút/link ≥ 44px (e2e kiểm tra). Giờ theo Asia/Ho_Chi_Minh. Tiền do code tính, không để AI tự tính.
- CSS mới để trong file css riêng được import bởi component (CSS thêm vào `app/globals.css` KHÔNG được Turbopack nạp). Class có tiền tố (ov-, pb-, cap-…) để tránh đụng class global (`.in`, `.out`, `nav`…).
- KHÔNG sửa `app/globals.css`, `components/sme/DueCalendar.tsx` (đang có thay đổi chưa commit của người khác ở checkout chính), `design/**`.
- Next giữ route đã mở ở dạng ẩn: trong e2e dùng `.filter({ visible: true })`.
- Migration: chỉ VIẾT file `supabase/migrations/20261202000011_capital_sources.sql`, KHÔNG apply (lead apply sau khi người dùng duyệt). Code phải chạy được (fallback rỗng) nếu bảng chưa có? — Không cần; lead apply trước khi deploy.
- Commit nhỏ, message tiếng Anh, kết thúc bằng dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Không push, không deploy.

## 1. Ô "Nguồn vốn" (có thể điều chỉnh) + làm input cho AI
- Mô hình: danh sách nguồn vốn của cửa hàng, mỗi dòng `{ id, kind: "owner" | "bank_loan" | "credit_line" | "family" | "supplier_credit" | "other", label, amount (VND ≥ 0), monthlyRate (lãi %/tháng, null), dueDate (null), note, updatedAt }`. Kèm tổng hợp do code tính: `totalCapital`, `borrowed` (mọi kind ≠ owner), `ownerShare` (%), `monthlyInterest` (Σ amount×rate), `nextDue`, cùng các chỉ số đối chiếu với sổ: `payableCoverage = (cash+bank)/totalPayable`, `workingCapital = cash + bank + totalOutstanding − totalPayable`.
- API: `GET /api/capital` → `CapitalSummary`; `PUT /api/capital` (thay cả danh sách, tối đa 20 dòng, zod), chỉ owner/editor; viewer chỉ xem. Bảng `capital_sources` + RLS giống các bảng khác (`is_shop_member(shop_id)` đọc, `'editor'` ghi) + audit `updated_at`.
- Dashboard: thẻ KPI "Nguồn vốn" (tổng, tỉ lệ vốn tự có/vay, lãi ước tính/tháng) bấm vào mở **panel chỉnh sửa** ngay trên trang (thêm/sửa/xoá dòng, chọn loại, số tiền có định dạng 1.000.000, lãi, ngày đáo hạn). Lưu lạc quan + hoàn tác. Trạng thái trống: "Chưa nhập nguồn vốn — thêm để AI tư vấn chính xác hơn".
- AI dùng dữ liệu này:
  - Agent (vòng 8): thêm read tool `get_capital` vào `lib/server/ai/agent-tools.ts` (+ `AgentToolName` trong contract, + mock `lib/core/agent-mock.ts`), trả card `totals` (Tổng vốn, Vay, Lãi/tháng, Vốn lưu động). Câu ví dụ: "Vốn của tôi đang bao nhiêu?", "Tuần này có đủ tiền trả nhà cung cấp không?" (so cash+bank+thu theo hẹn với phải trả).
  - Todo AI (`lib/core/todos.ts` / `/api/ai/todos`): gợi ý khi `payableCoverage < 1`, khoản vay sắp đáo hạn ≤ 7 ngày, lãi vay cao (> 2%/tháng) trong khi phải thu quá hạn lớn → "Thu X để giảm vay".
  - Chat/ask-buy nếu đang đọc CashDrawer thì đọc thêm capital (chỉ số do code tính, AI chỉ diễn giải).
- Test vitest cho tính toán + route + tool.

## 2. Thiết kế lại UX/UI: Tổng quan, Khách hàng, Nhà cung cấp
Mục tiêu: thân thiện, dễ theo dõi; **chia thành từng block rõ ràng, mỗi block có tiêu đề (và 1 dòng mô tả ngắn)**, thứ tự theo việc người dùng cần làm.
- Tổng quan (`/`):
  - **Bỏ** block "8 tuần tới: thu theo hẹn và cần trả" (biểu đồ cột tuần, `OverviewInsights.tsx` ~dòng 116) và block "Lịch trình 14 ngày tới" (`OverviewPage.tsx` ~dòng 1323) — dọn code/CSS liên quan, không để khoảng trống.
  - Chú thích lịch: "Có thu" → **"Phải thu"**, "Có trả" → **"Phải trả"** (`OverviewPage.tsx` ~dòng 730). Đổi màu: hiện "Phải trả" (cam đất) và "Quá hạn" (đỏ) quá giống nhau → chọn bảng màu phân biệt rõ, kể cả với người mù màu (ví dụ Phải thu xanh lá, Phải trả xanh dương/indigo, Quá hạn đỏ; "Cả hai" = nửa xanh lá/nửa màu phải trả). Áp dụng nhất quán ở mọi nơi dùng màu phải trả trên 3 trang (số tiền, chấm, thanh). Kiểm tra độ tương phản chữ ≥ 4.5:1.
  - Gợi ý bố cục block: (1) "Hôm nay cần làm" (todo AI), (2) "Tình hình tiền" (Phải thu / Phải trả / Nợ quá hạn / Nguồn vốn / Tiền đang có), (3) "Lịch thu – trả" (lịch tháng), (4) "Ai cần chú ý" (khách quá hạn, NCC sắp đến hạn), (5) các block phân tích còn lại có tiêu đề.
- Khách hàng (`/customers`) và Nhà cung cấp (`/suppliers`): giữ khác biệt theo đối tượng (khách = thu tiền/rủi ro; NCC = lịch trả/kế hoạch tiền), nhưng cùng ngôn ngữ block: header trang → block "Tổng quan" (KPI) → block "Cần xử lý" → block "Danh sách" (tìm, lọc, sắp xếp) → block phân tích. Mỗi block có tiêu đề + mô tả ngắn; khoảng cách đều; không còn khoảng trống lệch cột.
- Responsive: desktop 1440, laptop 1280, tablet 834, mobile 390 không tràn ngang.

## 3. Kiểm tra trước khi báo xong
- `npx tsc --noEmit`, `npx eslint .`, `npx vitest run` sạch.
- e2e web không đụng cổng 3100 của người dùng: tạo worktree QA tạm (`git worktree add --detach ~/so-no-qa-c HEAD`, `cp .env.local`, `cp -cR node_modules` — symlink làm hỏng Turbopack), chạy `PLAYWRIGHT_PORT=3110 npx playwright test e2e/main-flow.spec.ts e2e/offers.spec.ts e2e/round3.spec.ts e2e/calendar.spec.ts` (sửa e2e theo nhãn mới nếu cần), rồi xoá worktree QA.
- Chụp ảnh trước/sau 3 trang (1440 + 390) bằng Playwright với dữ liệu mẫu, lưu `docs/screens/r11-*.png`.
- Ghi báo cáo `docs/track-c-report.md`: đã làm gì, ảnh, quyết định màu (mã hex + tỉ lệ tương phản), migration cần apply.
- Báo lại lead ngắn gọn: danh sách commit trên `track-c`.
