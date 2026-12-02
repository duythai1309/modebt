# Brief 2026-12-02 — Tổng quan / Khách hàng / Nhà cung cấp: về giao diện tham chiếu + chia block có tiêu đề

Ảnh tham chiếu (của chủ sản phẩm) trong `docs/briefs/2026-12-02-pages-ref/`:
- `overview-target.jpg` — Tổng quan mong muốn.
- `overview-remove-agenda14.png` ("Lịch trình 14 ngày tới") và `overview-remove-8weeks.png` ("8 tuần tới: thu theo hẹn và cần trả") — HAI KHỐI NÀY PHẢI BỎ.
- `customers-target.jpg` — trang Khách hàng mong muốn.
- `suppliers-target.jpg` — trang Nhà cung cấp mong muốn.

## Yêu cầu chung (cả 3 trang)
1. Bố cục và nội dung bám sát ảnh tham chiếu. Không tự nghĩ ra layout khác (lần trước chủ sản phẩm đã từ chối redesign tự ý).
2. Chia thông tin thành các **block có tiêu đề** (tiêu đề section ngắn + 1 dòng mô tả nhỏ), thứ tự đọc từ "việc cần làm/ tổng quan" → chi tiết. Block phải nhìn ra ngay nhưng không phá bố cục ảnh: tiêu đề block là nhãn nhóm phía trên các card hiện có.
3. UX/UI: thân thiện, dễ quét; số tiền canh phải, tabular-nums; nút ≥44px (a11y e2e kiểm tra); không tràn ngang ở 390px; màu: phải thu xanh lá, phải trả xanh dương #1d4ed8, quá hạn đỏ, brand magenta.
4. Giữ các thay đổi đã được duyệt: nhãn "Phải thu"/"Phải trả", "Nợ quá hạn", tile "Nguồn vốn" sửa được, màu phải trả #1d4ed8. Ngoài các từ này vẫn tránh chữ "nợ".
5. Code tham khảo trong git: Tổng quan gốc ở commit `2db1b44`/`5dd6500` (`components/sme/OverviewPage.tsx`, `overview.css`); Khách hàng/NCC giống ảnh ở commit `088145d` (`components/sme/PartyBook.tsx`, `party.css`). Lấy lại cấu trúc từ đó rồi thêm block-title, đừng viết lại từ đầu.

## Tổng quan (`/so`) — lịch là trung tâm
- Đầu trang: chào + câu tóm tắt hôm nay + nút "Báo cáo đầy đủ"; dải KPI như ảnh (có Nguồn vốn).
- Block lớn nhất: **Lịch thu – trả** (tháng/tuần, Lịch | Danh sách, lọc Tất cả/Thu/Trả), chiếm cột trái rộng; cột phải: "Việc nên làm hôm nay" (AI), "Hôm nay", "Tiền chưa thu nằm bao lâu".
- Dưới: "Khách giữ nhiều tiền nhất", "Nhà cung cấp cần trả sớm", "Tiền về chờ gạch sổ".
- KHÔNG có "8 tuần tới…" và "Lịch trình 14 ngày tới".

## Khách hàng (`/customers`) — như `customers-target.jpg`
- Hàng trên: card hero "Tiền đang nằm ở khách" (tổng, số khách, thanh tuổi tiền 0–7/8–30/>30 ngày có số tiền và %, dòng "Tuần này đã thu … bán chịu mới …") + card "Ưu tiên nhắc hôm nay" (1–3, Nhắc / Nhận tiền).
- Dưới: danh sách (tìm, sắp xếp, chip lọc, cột Khách/Chưa thu/Chờ/Rủi ro/Nhắc, "Xem thêm") bên trái; bên phải chi tiết khách (số dư theo thời gian, nút hành động), "Lời hẹn thanh toán", "Đối chiếu sổ".
- Bỏ dải 6 KPI và 2 donut hiện tại (không có trong ảnh).

## Nhà cung cấp (`/suppliers`) — như `suppliers-target.jpg`
- Hàng trên: card hero "Cần trả nhà cung cấp" (tổng, Quá hạn / 7 ngày tới / Tiền đang có, câu "Tiền đang có đủ…") + "Lịch trả theo tuần" (cột Đủ tiền / Cần thêm tiền).
- Dưới: danh sách nhóm theo QUÁ HẠN / TRONG TUẦN NÀY / SAU ĐÓ với nút "Đã trả"; bên phải chi tiết NCC + "Đối chiếu theo lô hàng".
- Bỏ dải 6 KPI và donut hiện tại.

## Phân công (Herdr)
- **Codex w17:p3, worktree ~/so-no-b (track-b)**: chỉ Tổng quan — `OverviewPage.tsx`, `overview.css` (và component con chỉ dùng cho overview). Không sửa PartyBook/party.css.
- **Claude w17:p9, worktree ~/so-no-c (track-c)**: Khách hàng + Nhà cung cấp — `PartyBook.tsx`, `party.css` (+ components/sme/ui nếu cần). Không sửa OverviewPage/overview.css.
- Không deploy, không migration, không đụng ~/so-no (main có thay đổi chưa commit của người khác).

## Kiểm tra trước khi báo xong
- `npx tsc --noEmit`, `npm run lint`, unit `npx vitest run`.
- Mock dev server: `NEXT_PUBLIC_MOCK=1 npx next dev -p <port>` (chỉ 1 dev server mỗi thư mục; tắt trước khi chạy e2e cùng cổng).
- e2e mock trang mình sửa (cổng riêng, KHÔNG dùng 3100/3101/3102/3105/3109): Codex dùng PLAYWRIGHT_PORT=3121, Claude dùng 3122.
- Chụp màn hình 1440 + 390: `node scripts/qa/r11-screens.mjs http://localhost:<port> blocks 1440,390` (mock dev server ở cổng riêng), overflowX phải = 0; so với ảnh tham chiếu.
- Commit trên nhánh của mình, báo lại: commit hash, kết quả kiểm tra, đường dẫn ảnh chụp.
