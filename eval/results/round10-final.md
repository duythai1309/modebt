# Modebt vòng 10 — Eval AI (trước / sau khi sửa)

Chạy 2026-12-02 trên dev server cô lập (cổng 3109), Supabase + OpenAI thật, mỗi lượt dùng phiên ẩn danh mới có sổ mẫu. Không xác nhận ghi sổ trong eval.
Dữ liệu: 41 ảnh (1 hoá đơn GTGT viết tay thật + 40 ảnh mô phỏng: hoá đơn GTGT/bán hàng, phiếu giao hàng, biên lai, trang sổ; in + điền tay; xoay/mờ/tối/cắt), 40 câu giọng nói (giọng vi_VN "Linh", 3 tốc độ, có ồn), 67 câu lệnh chữ.

| Bộ | Chỉ số | Ban đầu (Codex) | Nền gpt-5.5 | Sau khi sửa |
|---|---|---:|---:|---:|
| OCR | Ảnh đúng toàn bộ | 0/1 (chỉ ảnh thật) | 9/41 | **35/41** |
| OCR | Trường đúng | 63,16% | 96,46% | **99,31%** |
| OCR | Phép đối chiếu đúng | 4/6 | 81,08% | **100%** |
| OCR | Thời gian p50 / p95 | 158,9 s | 15,0 / 24,3 s | **9,4 / 13,3 s** |
| Giọng nói | Câu đúng toàn bộ | 23/40 | 24/40 | **38/40** |
| Giọng nói | Trường đúng | 80,47% | 81,25% | **97,66%** |
| Giọng nói | WER / CER | 3,40% / 1,29% | 2,40% / 1,32% | 3,40% / 1,29% |
| Trợ lý (chữ) | Câu đúng toàn bộ | 57/67 | 59/67 | **65/67** |
| Trợ lý (chữ) | Trường đúng | 93,17% | 94,15% | **98,54%** |
| Trợ lý (chữ) | Thời gian p50 / p95 | 2,4 / 4,0 s | 2,9 / 6,0 s | 2,4 / 4,0 s |

## Đã sửa
1. Model đọc ảnh mặc định gpt-5.5 (pro bị quá hạn 90 s); phân loại và trích xuất chạy song song; fallback pro→gpt-5.5 theo từng lần gọi.
2. Ô bị thiếu/cắt (ngày, MST, thuế trên hoá đơn không thuế) không còn bị tính là "lệch" và không kích hoạt đọc lại.
3. Tự sửa một chữ số đọc sai bằng thông tin dư trên hoá đơn (số tiền bằng chữ, tiền hàng × thuế suất, tổng − thuế, thành tiền − tiền hàng = phần không chịu thuế); trường đã sửa có độ tin cậy ≤ 0,75.
4. Chuẩn hoá trong code: ngày về ISO (02/12/2026, 2-12-26, 5/1), ô "—" thành rỗng, nhận ra cửa hàng là bên mua dù khác dấu/hoa thường/tiền tố.
5. Chứng từ viết tay: định nghĩa "viết tay" gồm cả ô điền tay trên mẫu in; số tiền trên chứng từ viết tay luôn được tô "cần kiểm tra".
6. Giọng nói: đổi số đọc bằng chữ thành chữ số trước khi phân tích ("sáu trăm nghìn" → 600.000, "một triệu rưỡi" → 1.500.000, "mười lăm ngày" → 15 ngày), giữ tên như "chị Ba", "anh Nam"; bỏ dấu chấm cuối câu; "X hẹn trả … cuối tháng" là lời hẹn.
7. Trợ lý: mô tả công cụ rõ hơn (khoản sắp đến hạn ≠ tóm tắt tuần đã qua; số dư một người ≠ tìm theo tên).

## Còn lại
- Ảnh hoá đơn viết tay thật: model đọc sai vài chữ số rồi tự làm các số khớp nhau (kể cả phần bằng chữ), nên đối chiếu không phát hiện được. Vì vậy số tiền trên chứng từ viết tay luôn hiện "cần kiểm tra" và người dùng phải xác nhận trước khi ghi.
- OCR mô phỏng: 4 lỗi đọc ký tự viết tay nhỏ ("MD/26E" → "MDI/26E", "Túi" → "Tải"), 1 cờ viết tay.
- Giọng nói: tên mới chưa có trong sổ có thể nghe sai ("Hưng" → "Ngưng"); tên đã có trong sổ được gợi ý khi nhận diện.
- Trợ lý: 1 câu chọn công cụ khác nhưng hợp lý, 1 câu tách nhiều thao tác.
- Chưa có bộ eval cho gợi ý việc hôm nay, chat hỏi đáp và soạn lời nhắc.

File gốc: `eval/results/2026-12-02T*.json`. Chạy lại: `npm run eval -- --suite ocr|voice|agent|all --concurrency 4` (dev server cô lập ở cổng 3109).
