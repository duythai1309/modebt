# OCR: gpt-6.2-sol và gpt-6-luna qua Codex CLI

Source: main `197ad89`. Chạy: 2026-12-02T16:36:05.473Z → 2026-12-02T16:40:00.541Z.

Chỉ dùng `codex exec` với đăng nhập ChatGPT, `env -u OPENAI_API_KEY`, không tạo `.env.local`. Không dev server, Supabase, tomorrow.io.vn hay `eval/run.mjs`. Không sửa product code. Mỗi child dùng schema và ảnh tạm riêng, stdin đóng, sandbox read-only, không nạp user config; reasoning low cho cả hai. `detail: low/high` không truyền được qua CLI. `fastModel` tắt. Các fallback sẵn có của scanVision vẫn đi qua adapter CLI và được ghi model thực tế trong JSON.

Giới hạn ba tiến trình child đồng thời (đo cao nhất: 3); xử lý từng ảnh, sol trước rồi luna. Giữ nguyên deadline 28 giây của pipeline; adapter xử lý AbortSignal, có timeout an toàn 120 giây/child và không giả lập timeout SDK/API. Khởi động CLI/xếp hàng có thể làm thiếu lượt kiểm tra do deadline. **Độ trễ dưới đây là qua Codex CLI, không so với API.**

## Phạm vi và smoke

Đã chạy 9/81 ảnh với sol và 0/81 với luna. Dừng: Codex usage limit reached

- Smoke synthetic-001: gpt-6.2-sol, tổng 74500 (đáp án 74500), toàn bộ trường đạt.
- Smoke synthetic-001: gpt-6-luna, tổng 74500 (đáp án 74500), toàn bộ trường đạt.

## Kết quả

Accuracy dùng `compare()` và `expect`/`match` đúng như phần OCR của runner cũ. Sai một trường là trượt cả ca. Field/money accuracy tính các trường đã chấm được; request lỗi tính trượt ca nhưng không có field checks (xem cột lỗi). Chưa chạy không được tính là sai. Latency chỉ tính ca có kết quả cuối, không trộn timeout/lỗi. Nhóm printed và handwritten là hóa đơn theo ground truth; book là trang sổ riêng.

Money chính: total, subtotal, vatAmount, items[].amount và book-line amount, đúng danh sách brief. nonTaxable/unitPrice và các trường khác vẫn được chấm trong field accuracy và liệt kê khi khác biệt.

| Model | Nhóm | Ca đúng | Field accuracy | Money accuracy | Lỗi | CLI first p50/p95 ms | CLI final p50/p95 ms | Calls/ảnh |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| gpt-6.2-sol | overall | 7/9 | 98.88% (352/356) | 100.00% (45/45) | 1 | 12847 / 27922 | 20469 / 43690 | 6.67 |
| gpt-6.2-sol | ocr | 7/9 | 98.88% (352/356) | 100.00% (45/45) | 1 | 12847 / 27922 | 20469 / 43690 | 6.67 |
| gpt-6.2-sol | ocr-hard | 0/0 | — | — | 0 | — / — | — / — | — |
| gpt-6.2-sol | printed | 4/4 | 100.00% (190/190) | 100.00% (23/23) | 0 | 12847 / 20469 | 14040 / 20469 | 4.00 |
| gpt-6.2-sol | handwritten | 3/5 | 97.59% (162/166) | 100.00% (22/22) | 1 | 12559 / 27922 | 40114 / 43690 | 8.80 |
| gpt-6.2-sol | book | 0/0 | — | — | 0 | — / — | — / — | — |
| gpt-6-luna | overall | 0/0 | — | — | 0 | — / — | — / — | — |
| gpt-6-luna | ocr | 0/0 | — | — | 0 | — / — | — / — | — |
| gpt-6-luna | ocr-hard | 0/0 | — | — | 0 | — / — | — / — | — |
| gpt-6-luna | printed | 0/0 | — | — | 0 | — / — | — / — | — |
| gpt-6-luna | handwritten | 0/0 | — | — | 0 | — / — | — / — | — |
| gpt-6-luna | book | 0/0 | — | — | 0 | — / — | — / — | — |

### Kiểm tra bổ sung số tiền không chịu thuế

Money chính theo brief không bao gồm nonTaxable. Không nên đọc tỷ lệ money 100% ở trên như đã đúng mọi số tiền:
- gpt-6.2-sol: nonTaxable 87.50% (7/8).
- gpt-6-luna: nonTaxable —.

Ảnh thật, gpt-6.2-sol: chưa đạt. Các trường sai:

| Trường | Đáp án | Đọc được |
|---|---|---|
| items[0].note | "trong đó: giá chuyển quyền SDĐ 117.848.827; giá bán nhà 362.852.693 (theo HĐ góp vốn số 77/TTL-2006 ngày 30/6/2006, 95% giá trị HĐ)" | "trong đó\n- Giá chuyển quyền SDĐ 117.848.827\n- Giá bán nhà 362.852.693\n(Theo HĐ góp vốn số 77/TTL-2006 ngày 30/6/2006, 95% giá trị HĐ)" |
| nonTaxable | 117848827 | null |
| totalInWords | "Năm trăm mười sáu triệu, chín trăm tám mươi sáu nghìn, bảy trăm tám mươi chín đồng" | "Năm trăm mười sáu triệu, chín trăm tám mươi sáu ngàn, bảy trăm tám mươi chín đồng." |
| checks.total_math | true | false |

## Các ca so sánh được và trường khác biệt

Chỉ ghép ca cả hai model đã thử. Bảng liệt kê mọi trường một bên đúng, bên kia sai; request lỗi được thể hiện là thiếu kết quả. Không coi ảnh chưa chạy là model đọc sai.

Tổng: 0 ca ghép, 0 trường khác đúng/sai. Sol đúng toàn ca/luna sai: 0; luna đúng toàn ca/sol sai: 0.

## Lỗi, cảnh báo và vận chuyển

| Model | CLI processes | Token CLI input/output báo được | Không có usage | Fallback model |
|---|---:|---:|---:|---|
| gpt-6.2-sol | 60 | 1011956 / 7796 | 6 | không |
| gpt-6-luna | 0 | 0 / 0 | 0 | không |

Token là usage CLI báo được, có overhead agent và không đầy đủ khi hủy/lỗi; không phải số token/bill OpenAI API. ModelCalls là bộ đếm scanVision, có thể gồm yêu cầu định vị đã hủy trước khi chạy child. JSON gốc giữ warnings, checks, giá trị thực tế và trạng thái từng child.
- gpt-6.2-sol ocr/synthetic-008: Chưa đọc được ảnh. Bạn thử lại với ảnh rõ hơn nhé.

Child dùng tool ngoài việc đọc ảnh: 0.

## Khuyến nghị

Chưa đủ dữ liệu để quyết định đổi model: lượt này chưa hoàn thành 81 ảnh cho cả hai model. Giữ gpt-6.2-sol làm mặc định cho đến khi có đủ ca ghép, đặc biệt các trường tiền viết tay và ảnh hóa đơn thật. Kết quả/độ trễ CLI không được dùng để khẳng định tốc độ API; không chuyển sang API để bù phần thiếu.

Dữ liệu gốc: [JSON](2026-12-02-ocr-models-codex.raw.json), [smoke](2026-12-02-ocr-models-codex.smoke.json).
