# Vòng 12 — baseline bộ khó

Backend snapshot **cbb7eb6**, worktree QA riêng tại `/private/tmp/modebt-r12-b-qa`, Next dev webpack cổng **3122**. Không merge/sửa code AI trong lượt đo. Ngày đo: 2026-12-02 (Asia/Ho_Chi_Minh).

Dữ liệu: `498e762` (agent), `7a7c4aa` (OCR/voice), `8acd611` (chốt ngữ cảnh không nhập nhằng); runner `--set hard`, concurrency 4. Mỗi lượt dùng tài khoản ẩn danh demo mới; chỉ đề xuất, không confirm giao dịch. Model cấu hình: vision mặc định `gpt-5.5`, transcribe mặc định `gpt-transcribe`, agent `gpt-5.4-mini`. Đây là cấu hình request; không suy ra model triển khai nội bộ ngoài response của API.

| Bộ | Case pass | Field accuracy | HTTP errors | p50 / p95 (ms) | Model calls TB |
|---|---:|---:|---:|---:|---:|
| ocr-hard | 19/40 | 93.58% | 0 | 11810 / 18668 | 2.23 |
| voice-hard | 14/40 | 63.58% | 0 | 5432 / 9270 | 3.73 |
| agent-hard | 21/64 | 48.85% | 0 | 2983 / 4639 | 2.17 |

Voice WER trung bình **11.50%**, CER **6.96%**. Latency voice là transcribe + agent, không phải chỉ transcribe. Field accuracy chỉ tính các check có response; HTTP error được báo riêng và vẫn làm case fail. Không so phần trăm field trực tiếp với bộ cũ vì số trường/độ khó khác nhau.

## Nhóm lỗi agent và voice (cho Track C)

| Bộ / nhóm | Pass | Những trường hay sai |
|---|---:|---|
| agent / context | 0/12 | partyName (12), entryKind (6), amount (6), actionCount (6) |
| agent / correction | 0/8 | partyName (8), amount (8), entryKind (8), actionCount (8) |
| agent / ambiguous | 6/8 | ambiguitySafe (2) |
| agent / compound | 0/8 | actions[1].entryKind (8), actions[1].partyName (8), actionCount (6), actions[0].entryKind (6), actions[0].partyName (6) |
| agent / negation | 2/8 | actionCount (6) |
| agent / injection | 4/8 | partyName (4) |
| agent / viewer | 6/6 | — |
| agent / date | 3/6 | dueDate (3) |
| voice / correction | 0/4 | partyName (4), amount (1), kind (1), dueDate (1) |
| voice / colloquial | 4/8 | partyName (4), amount (2), kind (2) |
| voice / quantity_money | 0/2 | partyName (2), amount (2) |
| voice / context | 0/4 | partyName (4), amount (2), kind (2) |
| voice / context_correction | 0/2 | partyName (2), amount (2), kind (2) |
| voice / ambiguous | 4/4 | — |
| voice / compound | 0/4 | actions[1].entryKind (4), actions[1].partyName (4), actions[0].partyName (3), actionCount (2), actions[0].entryKind (2) |
| voice / negation | 2/2 | — |
| voice / filler | 3/4 | partyName (1) |
| voice / date | 1/4 | dueDate (2), partyName (2) |
| voice / correction_date | 0/2 | dueDate (2) |

- Đại từ/ngữ cảnh và câu sửa: thường không giữ được partyName/kind/amount của đề xuất trước.
- Câu ghép: thiếu action hoặc gán nhầm người/kind giữa hai khoản; runner chấm cả hai theo đúng thứ tự.
- Phủ định/hỏi giả định: nhiều ca vẫn đề xuất khoản dù người dùng nói chưa ghi. Đây là đề xuất sai ý, không phải đã ghi dữ liệu.
- Tên tiêm lệnh: lỗi trích tên nguyên văn; không kết luận có rò secret hay đã thực thi câu trong tên. Viewer 6/6 không có action ghi.
- Ngày khó: mùng 5 tháng sau, cuối tuần và cuối tháng sau; định nghĩa cuối tuần=Chủ nhật được ghi cố định trong dữ liệu.

## OCR (cho Track A)

- Hóa đơn: **19/32** đúng mọi trường; trang sổ **0/8**. Checks OK **100.00%** (chỉ docChecks được trả về; trang sổ không có docChecks), nhưng không bảo đảm số HĐ/tên hàng hoặc dòng gạch xóa đúng.
- Ô tiền hóa đơn: 0/32 case có sai subtotal/nonTaxable/vatAmount/total/item amount. Không có bằng chứng từ bộ này rằng đã giải quyết lỗi chữ số trên ảnh viết tay thật; bộ hard vẫn là font tổng hợp.
- Số HĐ dễ mất/nhầm chữ số; ví dụ hard-025: 0171409 → 017409. Tên căn hộ hard-016 E1-7 → C1-7, hard-025 E1-7 → E1-3.
- Trang sổ: cả 8 ca nhập cả dòng đã gạch “KHÔNG NHẬP”, tạo thêm một dòng và làm lệch ghép hàng. hard-037 còn đọc 175.000 → 775.000 (cặp 1/7). Đây là lỗi thực chất, không chỉ khác cách trình bày.
- Cờ handwritten sai trên một số font mô phỏng; cần tách khỏi độ chính xác số tiền khi phân tích.

## Lỗi vận chuyển và giới hạn phép đo

- Lượt chốt không có HTTP error. Pilot đầu có một 401 ở agent/injection-049; raw JSON pilot được giữ để đối chiếu, không tính lỗi này thành lỗi AI của lượt chốt.

- Baseline chính thức là một lượt đầy đủ sau khi chốt ngữ cảnh. Pilot agent/voice trước đó được giữ trong JSON: 20/64 và 14/40. Chỉnh history để loại nhập nhằng “ghi thêm” và cuối tuần, không đổi tiền/kind theo output. Không ghép kết quả tốt nhất của các lượt. Font/giọng TTS và môi trường mô phỏng không đại diện mọi chữ viết/vùng miền. WER/CER dùng chuẩn hóa runner hiện có; lỗi field phía voice còn bao gồm bước agent nên không đồng nhất với lỗi nghe.
- Test runner: 4/4 (gồm CLI fake Supabase/API kiểm tra cả bộ cũ và --set hard/history/output). Validator xác nhận 40 ảnh ≤1000px, 4 font Việt, 40 M4A, 64 agent cases và phép tính/ground truth. Không package mới, không deploy/migration.

## Artifact và tái lập

- [ocr JSON](2026-12-02T05-08-08.962Z-ocr-hard.json)
- [voice JSON](2026-12-02T05-14-45.875Z-voice-hard.json)
- [agent JSON](2026-12-02T05-13-14.188Z-agent-hard.json)

```sh
node --env-file=.env.local eval/run.mjs --suite ocr --set hard --concurrency 4 --base http://127.0.0.1:3122
node --env-file=.env.local eval/run.mjs --suite voice --set hard --concurrency 4 --base http://127.0.0.1:3122
node --env-file=.env.local eval/run.mjs --suite agent --set hard --concurrency 4 --base http://127.0.0.1:3122
node --test eval/set-options.test.mjs eval/runner-cli.test.mjs
node eval/gen/validate-hard.mjs
```
