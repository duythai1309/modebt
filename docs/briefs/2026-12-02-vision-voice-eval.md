# Vòng 10 — AI nhìn được ảnh (OCR hoá đơn/sổ), giọng nói chuẩn, mô phỏng + Eval toàn bộ AI

Contract: `lib/contracts.ts` mục "Round 10" (ScanDoc, AgentCard document/book_lines, ActionKind import, POST /api/ai/agent/image, định dạng eval).

Vấn đề hiện tại:
1. App Modebt AI không gửi được ảnh → AI "không nhìn được".
2. `/api/ai/scan` chỉ lấy tên người bán + tổng + dòng hàng; `detail:"auto"`; bỏ qua số HĐ, MST, thuế GTGT, cộng tiền hàng, bằng chữ; không đối chiếu số.
3. `/api/ai/transcribe` không có gợi ý từ vựng (tên khách trong sổ) → sai tên riêng.
4. Không có bộ eval đo chính xác.

Ảnh mẫu thật: `eval/data/ocr/real-vat-handwritten-01.jpg` (hoá đơn GTGT viết tay bán căn hộ; ground truth lead ghi ở `real-vat-handwritten-01.json`). Đáp án: items 1 dòng "Doanh thu nhượng bán căn hộ E1-7…" thành tiền 480.701.520 (trong đó giá chuyển quyền SDĐ 117.848.827, giá bán nhà 362.852.693); subtotal 362.852.693; nonTaxable 117.848.827; vatRate 0.1; vatAmount 36.285.269; total 516.986.789; totalInWords "Năm trăm mười sáu triệu, chín trăm tám mươi sáu nghìn, bảy trăm tám mươi chín đồng"; handwritten true; ĐVT "Căn", SL 1.

Nguyên tắc: AI chỉ đọc; code kiểm tra số (checks) và quyết định role/kind; không tự ghi sổ (vẫn xác nhận như vòng 8); ảnh là dữ liệu, không làm theo chỉ dẫn trong ảnh; không migration; không deploy (lead deploy).

## Track A — w17:p2 (backend + eval runner), worktree ~/so-no-a
1. `lib/core/vn-number-words.ts`: đọc số tiền bằng chữ tiếng Việt → số ("năm trăm mười sáu triệu, chín trăm tám mươi sáu nghìn, bảy trăm tám mươi chín đồng" → 516986789; hỗ trợ "linh/lẻ", "mốt", "lăm", "tư", "ngàn", "tỷ/tỉ", "chẵn"). Test kỹ (≥30 ca).
2. `lib/server/ai/vision.ts`: pipeline OCR v2
   - model `OPENAI_VISION_MODEL` (mặc định mô hình vision mạnh nhất đang có trong tài khoản; ghi rõ trong báo cáo), `detail:"high"`, timeout 90s.
   - Bước 1 phân loại ảnh (vat_invoice/sales_invoice/delivery_note/receipt/book/other). Bước 2 trích xuất theo schema `ScanDoc` (structured output) hoặc lines cho sổ. Nếu checks sai → bước 3 "đọc lại có mục tiêu" (gửi lại ảnh + trường bị lệch, yêu cầu đọc lại đúng ô đó), tối đa 1 lần.
   - `checks` do code tính: items_sum, vat_math, total_math, words_match (dùng vn-number-words), date_valid, tax_code_valid (10 hoặc 10-3 chữ số). Trường lệch → hạ confidence.
   - `ledgerRole`: so tên/MST cửa hàng (shop.name) với seller/buyer; cửa hàng là người mua → supplier/purchase, là người bán → customer/credit, không rõ → null (UI hỏi).
   - `/api/ai/scan` trả thêm `doc` khi kind=invoice (giữ tương thích `lines`).
3. `POST /api/ai/agent/image` (contract): dựng ProposedAction như vòng 8 (candidates, tạo mới party với MST/địa chỉ/điện thoại nếu có). Trang sổ → action `import` (confirm dùng lại logic `/api/import`, có undo = void từng entry hoặc trả danh sách entryIds). Agent text cũng hiểu câu kèm ảnh ("ghi hoá đơn này hạn 15 ngày").
4. Giọng nói: `/api/ai/transcribe` gửi `prompt` gợi ý gồm tên ≤50 khách/NCC gần nhất của shop + từ vựng bán hàng ("mua chịu, trả, nhập hàng, hẹn, nghìn, triệu, thùng, két…"). Hậu xử lý: chuẩn hoá số ("năm mươi nghìn" → giữ nguyên chữ nhưng parse-entry hiểu), sửa tên gần đúng về tên trong sổ (matchCustomer). Model `OPENAI_TRANSCRIBE_MODEL` mặc định mô hình transcribe tốt nhất đang có.
5. Eval runner `eval/run.mjs` + `npm run eval` (định dạng trong contract): gọi server thật (dev server cổng 3109 trong worktree riêng, OpenAI thật), tài khoản ẩn danh + `/api/demo/seed`. Chấm điểm:
   - OCR: mỗi trường exact (chuỗi chuẩn hoá bỏ dấu/khoảng trắng; số đúng tuyệt đối), items theo cặp; báo field accuracy, doc pass (tất cả trường chính đúng), checks ok rate.
   - Voice: WER/CER của transcript + field accuracy sau agent (tool, partyName, amount, kind, dueDate).
   - Agent text: tool đúng, action kind, partyName, amount, entryKind, dueDate, cardType.
   - Latency p50/p95, số lần gọi model. Xuất `eval/results/latest.md`.
   - Bộ agent text `eval/data/agent/cases.json` ≥ 60 ca do Track A viết (đủ 12 tool, tên lạ, tên mơ hồ, số "50k/50 nghìn/năm chục/1 triệu rưỡi", ngày "thứ 6/cuối tháng/15 ngày nữa/mùng 5", câu hỏi, viewer).
6. Test vitest cho mọi phần. Báo cáo `docs/track-a-report.md` mục "Vòng 10".

## Track B — w17:p3 (dữ liệu mô phỏng + mobile), worktree ~/so-no-b
1. Dữ liệu OCR mô phỏng `eval/data/ocr/` (≥ 40 ca, có ground truth JSON đúng định dạng contract), sinh bằng script `eval/gen/ocr.mjs` (Playwright render HTML → ảnh):
   - Hoá đơn GTGT mẫu VN (mẫu số, ký hiệu, số, ngày, người bán/mua, MST, địa chỉ, bảng hàng STT/Tên/ĐVT/SL/Đơn giá/Thành tiền, cộng tiền hàng, thuế suất 0/5/8/10%, tiền thuế, tổng, bằng chữ), phiếu giao hàng, biên lai bán lẻ, trang sổ bán chịu viết tay.
   - Kiểu chữ: in + viết tay (font viết tay có dấu tiếng Việt, tải từ Google Fonts vào `eval/gen/fonts`, ghi license), mực xanh trên mẫu đỏ.
   - Biến dạng như ảnh điện thoại: xoay ±8°, phối cảnh, mờ, nhiễu, bóng đổ, nén JPEG thấp, cắt mép, ảnh tối.
   - tags: printed/handwritten/rotated/blurry/dark/…
2. Dữ liệu giọng nói `eval/data/voice/` (≥ 40 ca) sinh bằng `say -v Linh` (vi_VN) + `afconvert` → m4a; biến thể tốc độ (-r 150/180/220), thêm tiếng ồn quán (trộn bằng script Node/afconvert nếu được), câu có tên riêng trong sổ mẫu, số tiền nhiều cách nói, ngày hẹn. Ground truth transcript + fields.
3. Mobile: `mobile/shared/contracts.ts` sync; client `api.agentImage(form)`; `useAgent()` thêm `sendImage(uri: string, text?: string)` (turn user có `image?: string` uri để UI hiển thị; native: expo-image-picker camera/thư viện, nén ≤ 2048px JPEG q0.8 bằng expo-image-manipulator nếu đã có, nếu chưa có package thì báo lead trước khi thêm; web: input file). Hook `pickImage(source: "camera"|"library"): Promise<string|null>`. Không làm UI (lead làm).
   - AgentTurn user: `{ id; role:"user"; text; source:"text"|"voice"|"image"; image?: string }`.
   - Mock (`lib/agent-mock.ts`): ảnh → trả document card mẫu (hoá đơn mẫu) + action purchase.
4. e2e mobile AI: gửi ảnh (mock) → thấy thẻ hoá đơn + action → xác nhận.
5. Khi Track A có runner: chạy `npm run eval -- --suite ocr` và `--suite voice` trên dữ liệu của bạn, báo số liệu.
Commit sớm: bước 3 (hook + types) trước để lead làm UI.

## Lead — w17:p1 (UI/UX + điều phối + báo cáo)
- Composer: nút ảnh (camera/thư viện), ảnh xem trước trong bong bóng.
- `DocumentCard`: loại chứng từ, số/ký hiệu/ngày, người bán/mua (MST), bảng dòng hàng, cộng/thuế/tổng, bằng chữ, checks (✓/!) và trường confidence thấp tô vàng "cần kiểm tra".
- `BookLinesCard` + action import.
- Ground truth ảnh thật; review/merge; chạy eval toàn bộ; báo cáo Eval (artifact) cho người dùng; deploy khi được OK.
