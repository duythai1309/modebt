# Trợ lý nổi vòng 2 — Track B

Nhánh `page-b2`, worktree `/Users/phamduythai/so-no-page-b2`, nền `aed2ae1` theo giao việc của lead (mới hơn nền ghi trong brief).

## Đã làm

- Gửi thêm `pageContext.window` dạng chữ, không ảnh: viewport tối đa 2.000 ký tự; dialog/sheet đang mở tối đa 1.500; nhãn ô focus tối đa 200. Đọc lại lúc gửi. Viewport dùng Range/getClientRects theo từng từ, giao với visual viewport và các vùng cuộn/cắt của tổ tiên: không gửi dòng ngoài màn hình hoặc nội dung bị overflow cắt.
- Bỏ nội dung ẩn, input/select/textarea/button và chính widget Moni. Dialog được gửi riêng, không lẫn vào viewport. Che số điện thoại trong cả ba trường; không đọc giá trị ô nhập. Giữ tham chiếu ô focus của trang khi Moni lấy focus, kiểm tra lại ô còn tồn tại/hiển thị để không gửi nhãn cũ sau khi đóng sheet hoặc đổi trang.
- Cho phép Ctrl/Cmd+K mở Moni phía trên một dialog đang mở để hỏi ngay về dialog đó. Không thay đổi bố cục các trang.
- Chi tiết khách/NCC chỉ gửi đối tác có id trên URL hiện tại và tối đa 10 dòng lịch sử thực sự đang render/hiển thị, kể cả lịch sử chuyển sang cột khác. Không còn danh sách 30 đối tác trong summary chi tiết; viewport chi tiết cũng giới hạn vào phần của đối tác hiện tại. Trang danh sách giữ summary danh sách như trước.
- Hàng chip “Đang xem” và “Trò chuyện mới” trên mobile không wrap; chip co và ellipsis, nút trò chuyện mới giữ đủ chữ. Đã xem ảnh ở 390px.

## Kiểm tra tối thiểu theo bổ sung của lead

```sh
npm run typecheck
npm run lint
npm test -- lib/client/page-context.test.ts
PLAYWRIGHT_PORT=3181 npm run e2e -- e2e/page-assistant-r2.spec.ts
```

- Typecheck xanh; lint 0 lỗi, 7 warning có sẵn ngoài phần sửa.
- Unit liên quan: **6 passed**, gồm 4 ca cũ và chỉ **2 ca mới** cho giao vùng viewport/scroll và che/cắt window.
- Một file E2E, chỉ **2 luồng**, chạy desktop 1440px và mobile 390px: **4 passed**. Luồng 1 gộp viewport sau cuộn, phần bị cắt/ẩn, dialog, focus và che SĐT/bỏ giá trị input/Moni. Luồng 2 gộp chi tiết khách và NCC, lịch sử hiện tại, không lẫn đối tác khác, header mobile tên dài.
- Không chạy unit toàn bộ hay các file E2E khác. E2E chặn mạng ngoài localhost và mọi API chưa được mock; agent được intercept trả fixture.
- Ảnh: `docs/screens/page-assistant-r2-desktop.png`, `docs/screens/page-assistant-r2-mobile.png` (chip tên dài để kiểm tra ellipsis).
- `npm ci` thành công trực tiếp trong worktree, node_modules là thư mục riêng. Lần đầu thiếu dung lượng; đã dọn cache npm có thể tạo lại và cài lại thành công. Không có `.env.local`.

## Giới hạn / bàn giao

- Ngữ cảnh chữ dựa vào DOM và hình học vùng nhìn thấy, không phân tích ảnh/canvas hay nội dung bị lớp khác che phủ; không gửi screenshot. Dialog và viewport nền được tách riêng.
- Kiểm thử trên Chrome desktop/mobile viewport, chưa thử bàn phím trên điện thoại thật hoặc tích hợp backend Track A vòng 2. Phần money guard, giải thích số và suggestions thuộc Track A.
- Không sửa `lib/contracts.ts`, backend hay bundle `/ai`; không dùng API key thật, không gọi OpenAI/Supabase thật, không merge/deploy.
