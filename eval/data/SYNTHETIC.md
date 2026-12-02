# Bộ dữ liệu mô phỏng vòng 10 (Track B)

Chạy từ root repo, không cần package mới:

```sh
node eval/gen/ocr.mjs
node eval/gen/voice.mjs
node eval/gen/validate.mjs
```

OCR: 40 cặp JPEG/JSON `synthetic-001`–`040`: 16 hóa đơn GTGT (thuế 0/5/8/10%), 8 hóa đơn bán hàng, 8 phiếu giao hàng, 4 biên lai, 4 trang sổ có dòng mua chịu/đã trả. Nội dung sinh bằng phép tính số nguyên độc lập với code OCR; template có số/mẫu/ký hiệu/ngày, người bán/mua, MST, địa chỉ, ĐVT/SL/đơn giá/thành tiền, cộng/thuế/tổng/bằng chữ. `expect` dùng giá trị thuần theo contract (không bọc DocField). Giữ nguyên ảnh thật `real-vat-handwritten-01` do lead cung cấp.

Biến thể: chữ in/viết tay có dấu, mực xanh/mẫu đỏ, xoay +6°/−7°, phối cảnh, blur, tối, nhiễu xác định, bóng đổ, JPEG quality 32 và cắt mép. Font Patrick Hand, nguồn https://github.com/google/fonts/tree/main/ofl/patrickhand, SIL OFL 1.1 kèm `eval/gen/fonts/OFL.txt`. Không cần network khi render lại. Chữ viết tay là font mô phỏng, không thay thế kiểm tra chữ viết thật.

Voice: 40 cặp M4A/JSON, 10 câu × 4 cấu hình (150/180/220 từ/phút sạch, 180 có nhiễu mô phỏng quán). `say -v Linh` (macOS vi_VN) → mono PCM16 22050 Hz → AAC 64kbps bằng afconvert. Nhiễu được tạo bằng Node (seed cố định), không phải ghi âm người thật. Có tên trong sổ mẫu, tên mới Anh Tuấn/Anh Hưng, “năm chục nghìn”, “một triệu rưỡi”, “thứ sáu”, “mười lăm ngày”, “cuối tháng”, ghi/nhắc/tra cứu/tạo khách. Câu lời hẹn dùng khách có sẵn Quán cà phê Góc Phố. `--command 5` sinh lại riêng câu thứ 6 (chỉ số 0-based).

Ngày tham chiếu của ground truth: **2026-12-02, Asia/Ho_Chi_Minh**. Khi eval ở ngày khác, cần cố định clock hoặc điều chỉnh các expected ngày tương đối; không coi ngày khác là lỗi model. Đây là dữ liệu tổng hợp để kiểm tra hồi quy, không đại diện đầy đủ giọng thật, vùng miền hay ảnh hiện trường. Không chứa tên/điện thoại/MST thật được thu thập từ người dùng.

`node eval/gen/validate.mjs` kiểm tra đủ số fixture/asset, container M4A, phép nhân dòng hàng/cộng tiền/tính thuế/bằng chữ. Đã xem trực quan mẫu hóa đơn viết tay xoay và trang sổ có bóng; đây là kiểm tra ground truth, không phải kết quả accuracy của AI.
