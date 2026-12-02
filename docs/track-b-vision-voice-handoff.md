# Track B — vòng 10

Commit sớm `33f0d98`: sync Round 10 contracts, multipart `api.agentImage(form, signal?)`, `useAgent().sendImage(uri, text?)`, `pickImage("camera"|"library")`, user turn có source=image và image URI. Lead UI đã tích hợp qua main `6dafed5`. Không thêm package.

- Picker dùng expo-image-picker hiện có (web là file input). Chuẩn bị ảnh dùng expo-image-manipulator: cạnh dài tối đa 2048, JPEG q0.8, kiểm tra 8 MB; dọn file upload sau thành công/thất bại/hủy phiên. Ảnh gốc giữ cho preview trong phiên.
- sendImage giữ nguyên luồng đề xuất/xác nhận, truyền text và tối đa 20 messages trong FormData, timeout 120 giây. Không ghi trước xác nhận; bỏ kết quả cũ sau reset/đổi sổ. Lỗi quyền picker được đưa vào agent.error và trả null để UI không có unhandled rejection.
- Preview ảnh chỉ ở bộ nhớ: không lưu data/blob/cache URI vào AsyncStorage để tránh quota và URL hỏng khi reload; hội thoại dạng chữ, thẻ và trạng thái xác nhận vẫn lưu bình thường.
- Mock image trả document card hóa đơn GTGT 600.000đ + purchase đúng NCC, hẹn 15 ngày mặc định; xác nhận và hoàn tác dùng đường cũ, confirm idempotent.

Commit dữ liệu `f45a0d2`: 40 OCR + 40 voice, script và font/license. Chi tiết/reproduce ở `eval/data/SYNTHETIC.md`. Đã kiểm tra ảnh đại diện và `node eval/gen/validate.mjs`: số lượng/asset/phép tính/bằng chữ hợp lệ. Buyer hóa đơn mô phỏng trùng tên shop demo backend “Tạp hóa Phú Lộc” để code có thể suy ra supplier. Bộ audio có 10 câu × 4 cấu hình tốc độ/nhiễu; không coi là 40 người nói khác nhau.

QA trên main UI mới: 140 unit tests; typecheck/lint/check:shared sạch; AI e2e 3/3, gồm file chooser thật → preview ảnh → document/checks/purchase → xác nhận → Đã ghi + Hoàn tác. Kiểm tra nút tối thiểu 44px và không có chữ bị cấm. Chưa chạy thiết bị iPhone thật.

Eval OCR/voice thật **chờ lead merge runner hoàn chỉnh và cung cấp hash**, theo cập nhật điều phối. Lượt khởi chạy thử runner nháp đã dừng trước khi có kết quả; không có accuracy/WER/CER được báo từ lượt này. Không deploy, không apply migration, không sửa contract gốc/backend. Không rebuild public/ai trong vòng này; lead export PWA sau khi hợp nhất UI/backend.
