# Review thiết kế Sổ Nợ

Đối chiếu năm artboard đầu vào với brief canvas, đặc tả sản phẩm và PRD UX. Các khoản tiền lấy theo sổ mẫu ngày 28/11/2026.

| Artboard | Mức độ | Vấn đề trong bản đầu | Cách sửa |
|---|---|---|---|
| Landing | Cao | Menu Hỏi đáp trỏ tới mục đã xóa. Mở sổ và Xem demo cùng dẫn đến sổ đã có dữ liệu. | Bỏ link thừa, tách luồng mở sổ mới và xem Tạp hóa Cô Ba. |
| Landing | Vừa | Hero cao cố định 560px. Ảnh và phiếu ghi sổ chen nhau khi cột hẹp. Bản minh họa desktop có thể bị cắt bên phải. | Co chữ theo khung, dành vùng riêng cho nhân vật và phiếu, cho bản desktop cuộn trong khung. Giữ năm ảnh gốc. |
| Landing | Thấp | “Hết cãi” và lời hứa “3 chạm là xong” lấn át lợi ích đối chiếu sổ. | Viết lại theo tình huống bán hàng và thao tác xác nhận. |
| Tổng quan, Khách hàng, Nhắc nợ | Cao | Báo cáo và Cài đặt trỏ tới #. Sidebar Nhắc nợ khác hai màn còn lại. | Dùng chung menu và chỉ báo trang hiện tại, bổ sung báo cáo và cấu hình VietQR. |
| Tổng quan, Khách hàng | Vừa | Bốn thẻ chỉ số giữ nguyên số cột ở màn hẹp. Bảng dễ ép tên và số tiền xuống dòng. | Dùng lưới tự xuống hàng, cho bảng có chiều rộng đọc được và cuộn riêng. |
| Khách hàng, Tổng quan, Landing | Vừa | Một số ngày ghi, mô tả rủi ro và số tiền hoạt động gần đây không khớp giao dịch mẫu. | Đối chiếu ngày và số dư, dùng lý do ngắn cho đúng khách. |
| Hộp thoại ghi nợ | Vừa | Nút chọn nhanh chỉ cao 34–38px. Trường tiền tắt viền focus. Thiếu cách nhận biết lúc đang hiểu giọng nói và khi micro lỗi. | Tăng vùng nhấn, khôi phục focus bàn phím, thể hiện hai trạng thái và đường quay về nhập tay. |
| Luồng bắt đầu | Cao | Chưa có màn sổ trống, người mới không biết tên tiệm là bắt buộc và ngân hàng có thể để sau. | Thêm hai lựa chọn và bước thiết lập có thể mở ngay trong artboard. |
| Luồng khách xem sổ | Cao | Link xem sổ mẫu mở giao diện chủ tiệm. Khách thiếu nơi đối chiếu số dư trước khi trả. | Tạo trang chỉ đọc với VietQR mẫu, thông tin chuyển khoản và lịch sử. |
| Toàn bộ | Vừa | Nhiều nhãn nhỏ, tương phản phụ thuộc nền, footer nằm trong thanh bên hoặc thiếu ở hộp thoại. | Dùng cỡ chữ dễ đọc, màu phụ đậm, gom lưu ý dự thi vào chân trang. Kiểm tra bố cục ở 390, 1024, 1280 và 1440px. |

## Kiểm tra sau khi sửa

- HTMLParser kiểm tra đóng/mở thẻ theo ngăn xếp trên cả 9 artboard. Đã kiểm tra 62 đích điều hướng và gửi form, kể cả fragment chọn khách trong màn nhắc.
- JSON đọc được. Danh sách boards và order khớp đủ 9 file. Bốn artboard mới rộng 1440px, cao 900px, nằm ở x = 1560 và y lần lượt 4200, 5220, 6240, 7260.
- Chrome qua Playwright đã mở 9 màn ở mỗi bề ngang 390, 1024, 1280 và 1440px với Be Vietnam Pro. Cả 36 lượt đều vừa bề ngang trang. Ở màn hẹp, bảng cuộn trong khung riêng. Năm URL ảnh gốc được ánh xạ sang WebP cục bộ khi xem trước.
- Thư mục review-shots có ảnh toàn trang ở 390px và 1440px cho từng artboard. Lượt xem cục bộ dùng HTML trực tiếp. Việc kiểm tra hiển thị bằng runtime support.js của canvas thuộc bước bàn giao cho lead.
- VietQR và các nút lưu ảnh, sao chép, gửi nhắc thể hiện giao diện mẫu. Mã QR trong bản thiết kế chỉ chứa nội dung minh họa.

## Lượt review cho doanh nghiệp nhỏ

Lấy bản chốt v18 làm mốc. Tình huống chính là cửa hàng bán chịu có một người phụ trách sổ. Các ngữ cảnh thiết kế gồm ghi khoản tại quầy, rà khoản phải thu cuối ngày và gửi khách bản đối chiếu. Đây là đánh giá thiết kế nội bộ.

| Màn | Mức độ | Điểm vướng | Thay đổi trong bản thiết kế |
|---|---|---|---|
| Landing | Vừa | Thông điệp tập trung vào giọng nói. Người xem phải xuống sâu mới thấy sổ giúp quyết định thu tiền thế nào. | Đưa ngay sổ mẫu, số phải thu và ba khách ưu tiên vào hero. Liên kết dẫn thẳng tới báo cáo mẫu. |
| Tổng quan, Báo cáo | Cao | Ba thanh tuổi nợ so với nhóm lớn nhất, dễ đọc nhầm thành tỷ trọng trong tổng nợ. | Dùng một thanh chia theo số tiền thực. Nhãn phần trăm đã làm tròn đi kèm số tiền. Chủ sổ có thể mở lời nhắc cho đúng khách từ báo cáo. |
| Khách hàng, Ghi khoản | Cao | Khó kiểm tra tác động của việc ghi nợ so với nhận tiền. | Dùng hai lựa chọn trong cùng hộp thoại, trình bày phép cộng hoặc trừ, số dư sau giao dịch và hành động xác nhận tương ứng với ví dụ. |
| Các màn quản lý | Vừa | Menu chiếm phần đầu màn điện thoại. Tên cửa hàng ở cuối sidebar trên máy tính. | Đưa cửa hàng lên đầu sidebar, giữ một nút ghi khoản chính, thu gọn menu trên màn hẹp. |
| Nhắc nợ | Vừa | Nhãn gửi dễ tạo kỳ vọng ứng dụng tự gửi. | Ghi rõ thao tác mở Zalo hoặc ứng dụng tin nhắn, tách phần soạn và bản xem trước của khách. |
| Bắt đầu, Cài đặt, Trang khách | Cao | Người mới thấy cả biểu mẫu ngay khi chưa chọn mở sổ. Trên trang khách, QR xuất hiện trước số tiền ở màn hẹp. | Mở thiết lập sau lựa chọn đầu tiên, thu gọn phần ngân hàng tùy chọn. Đưa số dư và tên tiệm lên đầu trang đối chiếu. |

Đã kiểm tra 9 artboard ở 390, 1024, 1280 và 1440px bằng Chrome/Playwright. Đã thử chuyển loại giao dịch, mở nhắc đúng Anh Tuấn từ báo cáo, dùng menu điện thoại và mở sổ với tên cửa hàng khi bỏ qua ngân hàng. Ảnh ở review-shots là bản sau lượt sửa này. Các phép tính trên artboard minh họa theo dữ liệu mẫu.
