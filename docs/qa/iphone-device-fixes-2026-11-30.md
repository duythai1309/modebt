# Sửa lỗi iPhone Release — 30/11/2026

Phạm vi: `mobile/` và tài liệu, branch `track-b`. Không đổi backend hay package.

1. Upload âm thanh và ảnh native append `File` của `expo-file-system` vào FormData, có tên file; bỏ object `{uri,type,name}`. Giữ xử lý web, giới hạn 4 MB, bearer và cơ chế dọn file sau request. Lỗi fetch gốc được log ở dev, thông báo kết nối vẫn tiếng Việt.
2. Tab bar tự dựng ẩn khi bàn phím mở, hiện lại khi đóng. iOS nghe sự kiện `keyboardWillShow/Hide`, Android nghe `keyboardDidShow/Hide`; ô nhập vẫn ở ngoài danh sách, dùng KeyboardAvoidingView của shell.
3. Hỏi AI đóng bàn phím sau khi gửi thành công, chạm ngoài ô nhập hoặc bắt đầu kéo danh sách. Giữ nguyên câu đang gõ khi chỉ đóng bàn phím.
4. Sau khi cấp quyền micrô, chờ app trở về foreground rồi chuẩn bị và ghi ngay, không cần bấm lại. Không coi trạng thái inactive ngắn của hộp quyền là rời app; vẫn dừng khi vào background. Hủy khi đang xin quyền hoặc chuẩn bị không khởi động bản ghi muộn.

Kiểm tra:
- `npm test`: 65/65 test, 14 file. Có test multipart chứa byte audio/ảnh, giữ nhánh web, kích thước file, sự kiện bàn phím hai nền tảng, cấp/từ chối/hủy quyền micrô.
- `npx tsc --noEmit`: đạt.
- `npx eslint .`: sạch.
- Playwright mock, ca “đóng bàn phím khi gửi và khi chạm nền hội thoại”: 1/1 đạt.
- Expo export iOS ở mock mode: đạt.
- Chưa xác nhận trên iPhone thật; lead cần build lại Release để kiểm tra upload thực tế, hình học bàn phím, kéo danh sách và cấp quyền micrô lần đầu.

Đối chiếu SDK đang cài (58): [global expo/fetch](https://docs.expo.dev/versions/v58.0.0/sdk/expo/), [File và FormData](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/), [expo-audio](https://docs.expo.dev/versions/v58.0.0/sdk/audio/), [Keyboard](https://reactnative.dev/docs/keyboard), [ScrollView](https://reactnative.dev/docs/scrollview).
