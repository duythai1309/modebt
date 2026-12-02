# Modebt vòng 10 — eval thật

Chạy trên localhost:3109, Supabase và OpenAI thật, phiên ẩn danh riêng được seed 52 đối tác. OCR dùng ảnh thật được cung cấp. Voice dùng 40 tệp từ worktree Track B. Agent có 67 ca. Không xác nhận thao tác ghi trong eval.

| Bộ | Ca đúng toàn bộ | Field accuracy | p50 | p95 | Model calls |
|---|---:|---:|---:|---:|---:|
| ocr | 0/1 | 63.16% | 158924 ms | 158924 ms | 4 |
| voice | 23/40 | 80.47% | 4370 ms | 7233 ms | 154 |
| agent | 57/67 | 93.17% | 2360 ms | 3977 ms | 164 |

Voice WER trung bình 3.40%, CER 1.29%. WER giữ dấu tiếng Việt, CER bỏ dấu và khoảng trắng như runner đã ghi rõ.

OCR checks OK 4/6. Các phép cộng có thể đúng dù model đọc sai chữ số. Ảnh thật vẫn sai thành tiền, subtotal, nonTaxable, vatAmount, total, totalInWords và note. Cần chủ cửa hàng đối chiếu ảnh trước khi xác nhận.

Vision mặc định gpt-5.5-pro, reasoning medium, detail high, timeout 90 giây mỗi lần gọi. Pro đã gặp timeout trên ảnh này; lượt OCR cuối chuyển sang gpt-5.5 sau lỗi kết nối/quá hạn và dùng tổng cộng 4 lần gọi. Transcribe dùng gpt-transcribe; text agent dùng gpt-5.4-mini (OPENAI_MODEL hiện có trong môi trường). Pro hỗ trợ reasoning medium theo [tài liệu OpenAI](https://developers.openai.com/api/docs/models/gpt-5.5-pro).

Bảng tổng hợp dùng lượt OCR chạy lại sau khi thêm fallback và lượt all cho voice/agent. Hai JSON gốc giữ nguyên trong thư mục này. Migration 20261202000010_agent_import.sql mới chỉ viết và kiểm tra cú pháp; lead cần review/apply trước khi xác nhận import từ ảnh.
