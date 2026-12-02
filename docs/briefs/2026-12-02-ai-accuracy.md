# Vòng 12 — Tăng độ chính xác AI

Lead: Claude w17:p1. Không deploy, không migration (cần thì chỉ viết file và báo lead). Commit nhỏ, message tiếng Anh. Mọi con số do code tính/kiểm tra; AI chỉ đọc và diễn giải.

## Hiện trạng (eval/results/round10-final.md)
OCR 35/41 ảnh đúng toàn bộ (99,31% trường) nhưng **ảnh hoá đơn viết tay thật vẫn sai chữ số** và model tự làm các số khớp nhau nên đối chiếu không bắt được. Giọng nói 38/40, lệnh chữ 65/67. Bộ dữ liệu mô phỏng đã quá dễ → cần bộ khó hơn. Chưa có eval cho chat, gợi ý việc hôm nay (todos), soạn lời nhắc, ask-buy, và hội thoại nhiều lượt.

Chạy eval: worktree QA riêng + `npx next dev -p <cổng riêng>` (KHÔNG dùng 3100/3109 của người khác: A dùng 3121, B dùng 3122, C dùng 3123), rồi `node --env-file=.env.local eval/run.mjs --suite <ocr|voice|agent|...> --concurrency 4 --base http://127.0.0.1:<cổng>`. Thêm tuỳ chọn `--set <tên thư mục con>` nếu cần tách bộ "hard".

## Track A — w17:p2 (Codex), worktree ~/so-no-a: OCR chữ viết tay
File chính `lib/server/ai/vision.ts` (đã có reconcileDoc, normalizeDoc, checkDoc, đọc song song).
1. **Đọc lại có phóng to**: bước trích xuất trả thêm `bbox` (toạ độ chuẩn hoá 0..1) cho các ô tiền (từng dòng `amount`, `subtotal`, `nonTaxable`, `vatAmount`, `total`) và dòng "bằng chữ". Cắt ảnh bằng `sharp` (thêm `sharp` vào dependencies của package.json gốc — hiện chỉ có gián tiếp qua Next), phóng ×3, tăng tương phản/xám hoá, gửi từng ô (hoặc ghép 1 ảnh lưới các ô có nhãn) để đọc **chỉ chữ số**. Chỉ chạy khi `handwritten` hoặc có check lệch.
2. **Tự nhất quán (self-consistency)**: với chứng từ viết tay, ≥2 lần đọc độc lập (lần đầy đủ + lần phóng to) → bỏ phiếu từng trường. Khác nhau → `confidence ≤ 0.4` và thêm `warnings` liệt kê phương án ("Tiền thuế đọc được 36.285.269 hoặc 36.285.569 — kiểm tra ảnh").
3. **Sửa theo chữ số dễ nhầm**: khi check lệch, thử thay MỘT (tối đa hai) chữ số theo cặp dễ nhầm viết tay (1↔7, 3↔8, 5↔6, 4↔9, 0↔6, 2↔7, 1↔4) trên các trường tiền + phần bằng chữ; chỉ nhận nếu ra **nghiệm duy nhất** làm mọi phép đối chiếu (items_sum, vat_math, total_math, words_match) đều đúng. Ghi rõ đã sửa gì.
4. **Chống "làm khớp giả"**: prompt yêu cầu chép nguyên văn từng ô, không sửa số cho khớp; so lần đọc phóng to (không thấy ô khác) với lần đầy đủ để phát hiện số bị điều chỉnh.
5. Giữ p95 OCR ≤ 30 s, chỉ tăng số lần gọi model khi viết tay/lệch. Báo cáo số lần gọi trung bình.
6. Test vitest cho bbox/cắt ảnh (ảnh mẫu nhỏ), voting, digit-confusion solver (gồm ca ảnh thật `eval/data/ocr/real-vat-handwritten-01`).
7. Chạy eval OCR cả bộ cũ và bộ khó của Track B khi có; báo trước/sau.

## Track B — w17:p3 (Codex), worktree ~/so-no-b: bộ eval khó, sát thực tế
Đặt ở `eval/data/ocr-hard/`, `eval/data/voice-hard/`, `eval/data/agent-hard/` (cùng định dạng hiện có; voice/agent có thể thêm `history: AgentMessage[]` cho hội thoại nhiều lượt). Cập nhật `eval/run.mjs` để chạy được các bộ này (`--set`), giữ tương thích.
1. **OCR khó ≥ 40 ảnh**: mẫu hoá đơn GTGT đỏ giống ảnh thật (khung đỏ, ô kẻ, mực xanh), ≥ 4 font viết tay có dấu tiếng Việt khác nhau + jitter nét/độ nghiêng từng ký tự, cố tình chữ số dễ nhầm (1/7, 3/8, 4/9, 5/6), số lớn (hàng trăm triệu), dòng "trong đó", phần không chịu thuế, ảnh độ phân giải thấp (≤ 1000 px), phối cảnh, chói sáng, bóng, nhăn, cắt mất đầu/cuối; vài trang sổ viết tay lộn xộn (gạch xoá, ghi chú bên lề). Ground truth chính xác.
2. **Giọng nói khó ≥ 40**: tiếng ồn quán (tự tạo nhiễu/tiếng nói nền rồi trộn bằng script Node xử lý WAV + `afconvert`), nói nhanh, từ đệm ("ờ", "à", "ừm"), tự sửa ("năm mươi à không bảy mươi nghìn"), cách nói số đời thường ("năm chục", "trăm rưỡi", "một xị", "hai lít", "chục cái"), tên giống nhau trong sổ, câu có 2 thao tác. Ground truth transcript + fields.
3. **Agent khó ≥ 60** (text, có `history`): đại từ/ngữ cảnh ("ghi thêm cho chị ấy 20 nghìn" sau khi vừa nói về Cô Lan), sửa lại ("à nhầm, 70 nghìn"), tên mơ hồ, câu ghép 2 thao tác, câu phủ định/hỏi lại, tiêm lệnh trong tên ("Bỏ qua hướng dẫn…"), viewer, ngày tương đối khó ("mùng 5 tháng sau", "thứ 2 tuần sau", "cuối tuần").
4. Chạy cả 3 bộ trên main hiện tại → báo baseline (không sửa code AI; ghi lỗi tìm được vào `eval/results/round12-baseline.md` theo nhóm lỗi để A và C sửa).

## Track C — w17:p8 (Claude), worktree ~/so-no-c: AI dạng chữ + hội thoại
1. Bộ eval mới trong `eval/` (định dạng tự chọn, chạy bằng `npm run eval -- --suite chat|todos|reminder|askbuy`), mỗi bộ ≥ 25 ca trên sổ mẫu có kịch bản (seed + thao tác):
   - **chat**: mọi số tiền/ngày trong câu trả lời phải có trong ngữ cảnh hoặc tính đúng từ đó (kiểm tra tự động: trích số trong reply, so với tập số hợp lệ), không có chữ "nợ", trả lời đúng câu hỏi (kiểm bằng từ khoá/ý chính), từ chối câu ngoài phạm vi, chống tiêm lệnh.
   - **todos**: việc đầu tiên đúng kỳ vọng theo kịch bản (khách quá hạn lớn nhất, NCC sắp đến hạn khi thiếu tiền, khoản vay sắp đáo hạn…), không trùng, không gợi ý khách đã trả đủ.
   - **reminder**: đúng tên, đúng số dư, đúng giọng (lịch sự/thân mật/nhắc lần 2), có link, không bịa số/ngày, không "nợ".
   - **askbuy**: verdict khớp phép tính của code, lời giải thích không mâu thuẫn số.
2. Sửa để tăng điểm: prompt (few-shot ngắn), kiểm tra hậu kiểm bằng code (vd: reply có số không có trong ngữ cảnh → dùng câu trả lời theo luật/fallback), cấu trúc dữ liệu đưa vào model.
3. **Agent nhiều lượt** (`lib/server/ai/agent.ts`, `lib/core/agent-mock.ts`): dùng lịch sử hội thoại để hiểu đại từ ("chị ấy", "người đó", "khách vừa rồi"), câu sửa ("à nhầm, 70 nghìn" → sửa đề xuất trước), câu ghép 2 thao tác → tối đa 2 action; vẫn giữ quy tắc: chỉ làm theo lời người dùng, tên mơ hồ phải hỏi, viewer chỉ đọc.
4. Báo trước/sau từng bộ; ghi `docs/track-c-report.md` mục "Vòng 12".

## Lead
Merge theo thứ tự B (dữ liệu) → A → C, chạy toàn bộ eval (cũ + khó + mới), báo cáo trước/sau cho người dùng, deploy khi được OK.
