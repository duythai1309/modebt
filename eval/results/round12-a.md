# Vòng 12 — Track A: OCR chữ viết tay

## Phạm vi và cách đo

Code chốt: `12e7f89`, từ main `cbb7eb6`. Eval thật dùng Supabase + OpenAI, concurrency 4, worktree QA riêng `/tmp/modebt-r12-a-qa`, cổng 3121. Không xác nhận ghi sổ, không deploy, không viết/apply migration. Không sửa contract, components hoặc mobile.

Bộ cũ gồm 41 ảnh tại `eval/data/ocr`. Bộ khó gồm 40 ảnh của Track B, dữ liệu commit `7a7c4aa`, runner hỗ trợ `--set` của Track B `d5d91dc`. Lượt hard chốt bắt đầu sau khi `diff -qr` xác nhận dữ liệu QA giống hoàn toàn thư mục Track B; không đổi gold hay scorer. Baseline hard dùng nguyên JSON do Track B đo trên main `cbb7eb6`, QA cổng 3122. Baseline bộ cũ và hai lượt sau đều đo ở 3121. Lead cần merge B trước A như brief để có dataset/runner hard.

Trước dùng `gpt-5.5`; sau mặc định `gpt-6.2-sol`, đã xác nhận khả dụng bằng request thật. `OPENAI_VISION_MODEL` vẫn ưu tiên nếu được cấu hình. `.env.example` đã cập nhật. Vì thay cả pipeline và model, không quy toàn bộ mức tăng cho thuật toán crop/vote.

Lệnh: `node --env-file=.env.local eval/run.mjs --suite ocr [--set hard] --concurrency 4 --base http://127.0.0.1:3121`. Số liệu dưới đây lấy từ một lượt chốt đầy đủ mỗi bộ, không ghép các ca tốt giữa nhiều lượt.

## Kết quả trước / sau

| Bộ / phiên bản | Đúng toàn bộ | Trường đúng | p50 | p95 | Lần gọi model / ảnh |
|---|---:|---:|---:|---:|---:|
| Cũ — trước | 34/41 | 1882/1895 = 99,31% | 8.992 ms | 14.355 ms | 86/41 = 2,10 |
| Cũ — sau | 36/41 | 1838/1852 = 99,24% | 10.799 ms | 28.504 ms | 417/40 = 10,43 (*) |
| Khó — trước | 19/40 | 846/904 = 93,58% | 11.810 ms | 18.668 ms | 89/40 = 2,23 |
| Khó — sau | 37/40 | 901/904 = 99,67% | 12.518 ms | 17.341 ms | 576/40 = 14,40 |

(*) Bộ cũ sau có một HTTP 502/timeout ở synthetic-001; ca này tính trượt toàn bộ nhưng runner không có field checks/modelCalls từ response lỗi. Vì vậy mẫu số field khác baseline và trung bình model calls chỉ tính 40 response có bộ đếm, không coi request lỗi là 0 lần gọi. Số trường đúng trên response thành công giảm nhẹ; chưa thể kết luận mọi mặt đều tốt hơn. p95 cả hai bộ dưới 30 giây, nhưng số lần gọi/cost tăng đáng kể. Budget model 28 giây không phải SLA HTTP tuyệt đối vì còn xử lý ảnh, auth và scheduling.

Ảnh thật `real-vat-handwritten-01`: 5 trường tiền trước đúng 1/5, sau đúng **5/5**: thành tiền 480.701.520; subtotal 362.852.693; nonTaxable 117.848.827; VAT 36.285.269; total 516.986.789. Thuế suất 10% đúng. Thời gian 37.080 → 13.233 ms, model calls 2 → 15. Chứng từ vẫn trượt exact-match vì `items[0].note` khác dấu/ngắt dòng và `totalInWords` dùng “ngàn” thay “nghìn”/dấu câu. Không sửa đáp án để che khác biệt này.

Lỗi còn lại sau:
- Bộ cũ: synthetic-001 timeout; synthetic-005 thông tin hai bên/role/MST; synthetic-023 subtotal/nonTaxable/total_math; synthetic-037 một amount; ảnh thật hai trường chuỗi nêu trên.
- Bộ khó: hard-005 và hard-013 sai invoiceNo; hard-037 sai amount dòng đầu. 7/8 trang sổ khó đúng toàn bộ, so với 0/8 baseline.

## Thay đổi

- Thêm sharp trực tiếp. Bbox chuẩn hóa x/y từ góc trên trái, kiểm tra ngoài ảnh/ô rỗng; decode lossless một lần, crop phóng ×3 với hai biến thể màu và kênh đỏ khử khung hóa đơn; không tái nén JPEG trước crop.
- Đọc bố cục song song với trích xuất; prompt chép từng ô, không cộng hay điều chỉnh số. Với viết tay/check lệch, đọc hai ảnh crop độc lập, chỉ thấy một ô mỗi request. Trang sổ cũng kiểm tra số tiền riêng, bỏ dòng bị gạch hủy.
- Vote từng trường; bất đồng/thiếu đọc hạ confidence ≤0,4, giữ các phương án trong warnings, truyền warnings sang thẻ agent để người dùng kiểm tra. Giá trị viết tay dù đồng thuận vẫn cần kiểm tra theo cơ chế hiện có.
- Solver thử tối đa hai ký tự theo đúng các cặp dễ nhầm, nhận duy nhất khi đủ và đúng cả items_sum/vat_math/total_math/words_match; ghi rõ sửa gì, hạ confidence. Không suy ra ô bằng phép trừ để làm chứng từ viết tay khớp. Nếu crop làm checks sai trong khi lần đọc toàn ảnh đã đúng, giữ lại bộ giá trị nguyên bản đã quan sát, vẫn giữ cảnh báo bất đồng; phép toán không chứng minh OCR đúng.
- Budget dùng chung 28 giây, maxRetries=0; parse lại JSON bọc văn bản, fallback model trong thời gian còn lại khi output lỗi. Mỗi ảnh tối đa 24 ô tiền được đọc crop để giới hạn tải; phần vượt/mất bbox/đọc lỗi cần đối chiếu thủ công, không tự xác nhận.
- Parser số bằng chữ chấp nhận dấu kết dòng hóa đơn `./.`. Không thay contract.

## Kiểm thử và commit

Chạy tuần tự trên code chốt: **336/336 tests, 59 file**, `npm run typecheck`, `npm run lint`, `git diff --check` sạch. Test gồm crop/biên ảnh/lossless, voting và cảnh báo, nghiệm duy nhất/đa nghiệm với một/hai chữ số, số tiền thật, retry/budget, giữ warnings trong agent.

Các bước chính: `bf938cc` crop/sharp; `3bd7853` vote/solver; `fe94a2b` pipeline; `c8c03af` cảnh báo agent; `3819257` trang sổ; `c032fd0` vote hai crop; `b0389af` model và parser; `13423e9` phục hồi JSON/budget; `12e7f89` crop lossless. Các commit tinh chỉnh trung gian giữ trong lịch sử track-a.

## JSON gốc

- Trước cũ: [2026-12-02T05-00-47.151Z-ocr.json](2026-12-02T05-00-47.151Z-ocr.json)
- Trước khó (Track B): [2026-12-02T05-08-08.962Z-ocr-hard.json](2026-12-02T05-08-08.962Z-ocr-hard.json)
- Sau cũ: [2026-12-02T05-49-34.251Z-ocr.json](2026-12-02T05-49-34.251Z-ocr.json)
- Sau khó: [2026-12-02T05-55-57.853Z-ocr-hard.json](2026-12-02T05-55-57.853Z-ocr-hard.json)
