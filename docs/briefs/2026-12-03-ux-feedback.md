# UX feedback round (2026-12-03) — 2 tracks song song

Lead: Claude w17:p1. Ảnh người dùng: `/Users/phamduythai/so-no-session/docs/briefs/2026-12-03-ux-feedback-ref/imgNN.png` (mở bằng công cụ xem ảnh).
Base: commit `938c069` (đang chạy trên production).

## LUẬT CỨNG (cả 2 track)
- Chỉ sửa đúng những gì được yêu cầu. KHÔNG đổi bố cục / màu / tính năng khác (người dùng đã từ chối các bản "thiết kế lại" tự ý).
- Chỉ sửa file thuộc track của mình (danh sách bên dưới). Cần sửa file ngoài danh sách → hỏi lead trước.
- KHÔNG dùng API key thật: không chạy `next dev` với `.env.local`, không gọi OpenAI/Supabase thật. Chỉ `NEXT_PUBLIC_MOCK=1`, unit test, e2e mock.
- KHÔNG deploy, KHÔNG merge vào main, KHÔNG sửa worktree khác.
- Next chỉ cho 1 dev server / thư mục. Dùng cổng riêng: Track A 3131, Track B 3132.
- Wording tiếng Việt tự nhiên, ngắn, chủ tiệm tạp hoá đọc là hiểu ngay. Người dùng cho phép dùng chữ "nợ" ở những chỗ được yêu cầu.
- Commit trên nhánh của mình, message rõ ràng. Cập nhật/viết lại e2e & unit test bị ảnh hưởng.
- Kết thúc: trả lời ngắn gọn (tiếng Việt) gồm commit, danh sách thay đổi theo từng ảnh, kết quả test (tsc, lint, unit, e2e mock) + ảnh chụp trước/sau (lưu vào `docs/screens/ux-0312/`).

---

## Track A — Codex `techday-ux` (w17:p2), worktree `~/so-no-a`, nhánh `ux-a`
File được sửa: `components/sme/OverviewPage.tsx`, CSS của overview (`components/sme/overview*.css`), `components/customer/EntrySheet.tsx`, `components/voice/ConfirmParsed.tsx`, `mobile/lib/format.ts` (chỉ wording), e2e/test liên quan.

**A1 (img01)** — Ô chọn loại giao dịch "Khách mua chịu | Nhận tiền | Nhập hàng chịu" (EntrySheet, ConfirmParsed, và nhãn tương ứng trong mobile/lib/format.ts nếu có):
đổi thành **"Khách mua chịu | Khách trả nợ | Nhập hàng trả sau"** (Nhận tiền → Khách trả nợ; Nhập hàng chịu → Nhập hàng trả sau). Chỉ đổi nhãn hiển thị, không đổi giá trị `credit/payment/purchase`.

**A2 (img02)** — Bỏ dòng gợi ý "Gõ “85k” cũng hiểu" ở **mọi** ô nhập tiền (grep toàn bộ `components/`, `app/`, `mobile/` — nếu nằm ở file ngoài danh sách thì vẫn được sửa riêng dòng đó). Không bỏ tính năng hiểu "85k".

**A3 (img03)** — Hàng KPI trang Tổng quan (`/so`): hiện có 5 ô ngang bằng nhau (Phải thu, Phải trả, 7 ngày tới, Nợ quá hạn, Nguồn vốn).
Thiết kế lại để **Nguồn vốn, Phải thu (nợ phải thu), Phải trả (nợ phải trả)** là 3 chỉ số CHÍNH: 3 thẻ lớn, nổi bật, nằm hàng đầu (thứ tự gợi ý: Nguồn vốn · Phải thu · Phải trả), số to, mắt người dùng rơi vào đây trước.
**7 ngày tới** và **Nợ quá hạn** là PHỤ: nhỏ hơn hẳn, nhẹ hơn (ví dụ 2 thẻ/dòng tóm tắt gọn bên dưới hoặc bên cạnh), không tranh chú ý với 3 thẻ chính.
Nguồn vốn khi chưa nhập: thẻ chính vẫn giữ chỗ, hiển thị lời mời nhập vốn rõ ràng (nút "Nhập vốn").
Giữ màu tiền hiện có (phải thu xanh lá, phải trả xanh dương). Chỉ đụng hàng KPI, phần dưới (lịch, panel phải) giữ nguyên. Kiểm tra 1440, 1280, 390 px.

**A4 (img04)** — Panel chi tiết ngày khi bấm vào lịch ("2 NGÀY TRƯỚC · Thứ Ba, 01/12", ô "Thu theo hẹn +85.000đ" / "Cần trả —", dòng "Cháo dinh dưỡng · Khách hẹn trả · Quá hạn · Nhận tiền"): đang khó hiểu.
Viết lại để nhìn là hiểu ngay, ví dụ hướng:
- 2 ô tóm tắt → "Khách hẹn trả mình: 85.000đ" / "Mình phải trả: Không có" (không dùng dấu "—" trơ trọi, không dấu "+" khó hiểu).
- Dòng khách → "Cháo dinh dưỡng hẹn trả 85.000đ · trễ 2 ngày" (trạng thái nói bằng lời, có số ngày), nút "Đã nhận tiền".
- Dòng nhà cung cấp tương tự: "Trả <NCC> 120.000đ · còn 3 ngày", nút "Đã trả".
Tự quyết wording cuối cùng nhưng phải ngắn và rõ. Áp dụng nhất quán cho mọi trạng thái (quá hạn, hôm nay, sắp tới, đã xong).

---

## Track B — Codex w17:pD, worktree `~/so-no-b`, nhánh `ux-b`
File được sửa: `components/sme/PartyBook.tsx`, `components/sme/party.css`, `components/sme/money.css`, `components/sme/ui/*` (chỉ nếu cần), e2e/test liên quan (`e2e/parties.spec.ts`…).

**B1 (img05)** — Trang Khách hàng: bỏ hẳn khối tuổi nợ "0–7 ngày / 8–30 ngày / Trên 30 ngày" (3 ô %) **và** dòng "Tuần này đã thu … bán chịu mới …" + nhãn "▲ thu được …% số bán chịu". Sau khi bỏ, không để khoảng trống (BalancedColumns/useSlotBalance phải cân lại).

**B2 (img06)** — Thẻ chi tiết khách hiện ra khi bấm vào một khách: thêm tiêu đề **"Thông tin chi tiết khách hàng"** ở đầu thẻ (trang Nhà cung cấp tương ứng: "Thông tin chi tiết nhà cung cấp"). Không đổi gì khác trong thẻ.

**B3 (img07)** — Trang Nhà cung cấp: bỏ hẳn khối "Lịch trả theo tuần" (biểu đồ cột). Và đổi màu tiền của trang Nhà cung cấp từ đỏ trở lại **xanh dương** (như phải trả ở trang Tổng quan, `--money-out` #1d4ed8 / tông xanh tương ứng cho nền nhạt, đậm). Kiểm tra mọi chỗ trên trang NCC đang dùng `--money-payable*` / `.pb-pay` (số dư, bảng, chip đến hạn, biểu đồ…), giữ độ tương phản ≥ 4.5:1. Màu đỏ chỉ còn dùng cho trạng thái "quá hạn" nếu đang có.

**B4 (img08)** — Khối "Đối chiếu theo lô hàng" (chi tiết NCC) đang khó hiểu. Viết lại & đơn giản hoá:
- Tiêu đề dễ hiểu (ví dụ "Lịch sử nhập hàng & trả tiền").
- Hộp thông báo: chỉ 1 câu hành động, ví dụ "Cần trả 105.000đ — hạn 13/11, đã trễ 20 ngày". Bỏ câu "Các khoản đã trả được trừ vào kỳ hạn sớm nhất trước".
- Cột số tiền: không dùng dấu +/− khó hiểu; nói bằng lời/nhãn: "Nhập hàng · nợ thêm 125.000đ", "Đã trả 120.000đ". Cột "Số dư sau" → "Còn nợ".
- Giữ bộ lọc Tất cả / Nhập hàng / Đã trả.

**B5 (img09)** — Chi tiết Nhà cung cấp: bỏ biểu đồ "Số dư theo thời gian". (Trang Khách hàng giữ nguyên biểu đồ này — img06 không yêu cầu bỏ.)

**B6 (img10)** — 2 ô kỳ hạn dưới biểu đồ ("Đến hạn 13/11 · quá hạn 20 ngày 105.000đ", "Đến hạn 17/01/2027 · còn 45 ngày 125.000đ") khó hiểu. Viết lại để đọc là hiểu: ví dụ "Trễ 20 ngày · cần trả 105.000đ" (dòng phụ "hạn 13/11") và "Còn 45 ngày · trả 125.000đ" (dòng phụ "hạn 17/01/2027"). Trạng thái là ý chính, ngày là ý phụ. Sau khi B5 bỏ biểu đồ, các ô này vẫn phải nằm gọn, không khoảng trống.
