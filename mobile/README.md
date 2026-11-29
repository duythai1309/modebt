# Modebt cho iPhone

Expo SDK 58, React Native 0.88, TypeScript và Expo Router. App dùng các native module có trong Expo Go, font Momo Trust Sans được đóng gói cùng ứng dụng (giấy phép trong `assets/fonts/OFL.txt`). Không cần Xcode hoặc development build để thử bằng Expo Go.

## Chạy trên iPhone bằng mock

```sh
cd /Users/phamduythai/so-no-b/mobile
npm ci
# Với bản clone mới: copy .env.example thành .env.local.
EXPO_PUBLIC_MOCK=1 npx expo start --go --port 8081
```

Mở Expo Go hỗ trợ SDK 58 trên iPhone, để máy tính và điện thoại cùng mạng rồi quét QR của Metro bằng Camera. Expo Go có thể yêu cầu đăng nhập tài khoản Expo theo phiên bản ứng dụng; app Modebt không yêu cầu người dùng đăng nhập. Nếu mạng LAN không kết nối được, dùng `npx expo start --go --tunnel` (CLI có thể yêu cầu cài công cụ tunnel).

Sổ ban đầu trống: chọn **Xem thử với dữ liệu mẫu**, hoặc **Bắt đầu sổ mới** và nhập tên tiệm. Mock không gọi Supabase/backend; store trong bộ nhớ reset khi tải lại ứng dụng. Trong mock, Ghi giọng nói không bật micrô: transcribe trả câu mẫu được ghi rõ trên màn hình; vẫn đi qua parse, kiểm tra, lưu và hoàn tác. Không dùng dữ liệu hoặc liên kết mẫu để thanh toán/đối chiếu thật.

## Dùng backend thật

Trong `.env.local` (không commit), điền:

```dotenv
EXPO_PUBLIC_API_URL=https://tomorrow.io.vn
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
EXPO_PUBLIC_MOCK=0
```

Hai giá trị Supabase công khai của worktree đã được sao chép từ `.env.local` ở root vào cấu hình local mobile. Bản clone mới lấy cùng giá trị `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Không dùng service role. Khởi động lại Metro sau khi đổi biến môi trường:

```sh
EXPO_PUBLIC_MOCK=0 npx expo start --go --clear --port 8081
```

App dùng `signInAnonymously`, lưu phiên qua AsyncStorage, làm mới token khi app hoạt động; mỗi request lấy bearer token hiện tại. Cần backend Track A đã triển khai hỗ trợ bearer và `/api/ai/transcribe`. App không tự tạo phiên khác khi gặp lỗi xác thực.

Ghi giọng nói thật xin quyền micrô, ghi m4a tối đa 60 giây / 4 MB, gửi multipart field `audio`, nhận chữ rồi parse. Nội dung chỉ hiện sau khi dừng và transcribe; không giả lập transcript trực tiếp. Người dùng sửa và xác nhận trước khi lưu. Bản ghi tạm được dọn sau xử lý/hủy; rời app sẽ dừng ghi. Bản Expo Go dùng thông báo quyền hệ thống của Expo Go; lời giải thích tiếng Việt có ngay trong UI. `NSMicrophoneUsageDescription` trong app config áp dụng khi build app riêng.

Hai nút Zalo/tin nhắn mở share sheet iOS; người dùng chọn ứng dụng để gửi. Hủy share sheet không ghi nhật ký. API `channel` phản ánh nút đã chọn, không xác nhận ứng dụng thực tế hoặc việc khách đã nhận tin. Mở bản đối chiếu web bằng link backend; nút này tắt trong mock vì token mẫu không tồn tại trên backend thật.

## Kiểm tra và ảnh

```sh
npm run check:shared
npm test
npm run typecheck
npm run lint
npx expo-doctor
EXPO_PUBLIC_MOCK=1 npm run export:web
npm run e2e
# Kiểm tra bundle Hermes iOS mà không cần Xcode:
EXPO_PUBLIC_MOCK=1 npx expo export -p ios --output-dir .expo/native-export
```

E2E dùng Chrome đã cài, xuất web bằng mock vào `.expo/e2e-web` và phục vụ bản export tại `127.0.0.1:8084`; không tái sử dụng server đang chạy hoặc ghi đè bản export backend thật trong `dist/`. Cấu hình e2e bật `EXPO_PUBLIC_MOCK_MISHEARD=1` để tái hiện tên nghe sai nhưng có candidate; chạy mock thông thường không bật biến này. Chụp 9 ảnh 390×844 vào `../docs/screens/iphone-*.png`. Kiểm tra lỗi JS/console, tràn ngang, vùng chạm >=44px và chân trang trên thanh tab. Chia sẻ trên web được giả lập Web Share API; đây không phải kiểm thử trên thiết bị iOS thật.

## Mã dùng chung

`npm run sync:shared` chỉ **đọc** contract, mock web và ba helper thuần từ root, sinh bản sao có header vào `shared/`. Contract được sao chép nguyên nội dung; mock chỉ thay đường dẫn import, UUID sang `expo-crypto` và origin link mẫu. `check:shared` phát hiện lệch nguồn; không sửa file sinh bằng tay. Mobile adapter bổ sung transcribe mẫu, đọc số tiền bằng chữ và hạn trả trong mock. Không sửa contract/core/server/root app hoặc Supabase.

Route trong `src/app/`: `/`, `/customers`, `/entry`, `/listening`, `/review`, `/manual`, `/suppliers`, `/reports`, `/remind`. Các màn bổ sung: `/party` xem lịch sử và ghi từ đối tác, `/settings` sửa tiệm/ngân hàng. Điều hướng dùng Expo Router; provider giữ draft qua các bước.

Tài liệu đã đối chiếu: [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), [Audio](https://docs.expo.dev/versions/v58.0.0/sdk/audio/), [Router layouts](https://docs.expo.dev/router/basics/navigation-layouts), [Supabase React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native). Báo cáo bàn giao: [docs/track-b-report.md](../docs/track-b-report.md), phần iPhone Expo.


## Vòng 3

Các màn mới: chụp sổ/duyệt, hóa đơn, ngăn kéo, tiền về, hỏi nhập hàng/trả sau, lời lỗ, lịch trả, tuần và người dùng chung. Hôm nay có lối vào các mục này; Ghi giọng nói có Chụp hóa đơn. Chưa triển khai OTP. Đổi máy dùng mã mời một lần 6 chữ số (hạn 24 giờ) qua `/members/join`.

Chạy bằng `EXPO_PUBLIC_MOCK=1 npx expo start --go --clear --port 8081` khi backend vòng 3 chưa sẵn sàng. Không cần sửa cấu hình backend thật trong `.env.local`. Mock có mã `246810` (editor) / `135790` (viewer) cho sổ trống; invite tạo trong mock chỉ dùng trong cùng tiến trình JS, không đồng bộ nhiều iPhone. Dữ liệu thật và RLS dùng API của Track A sau tích hợp.

Package mới, đều thuộc Expo SDK 58: `expo-image-picker` (máy ảnh/thư viện), `expo-image-manipulator` (JPEG và giới hạn 4 MB), `expo-notifications` (nhắc cục bộ). Trên iPhone, chủ tiệm bấm Bật nhắc trước hạn để xin quyền; app đặt lịch lúc 08:00 Việt Nam ngày trước hạn. Web hiển thị lịch và thông báo không hỗ trợ bật nhắc cục bộ. Không dùng push token hoặc dịch vụ gửi thông báo từ xa. Cần thử quyền/camera/thông báo trên iPhone thật; export iOS không thay thế kiểm tra thiết bị.

Ảnh và luồng mới tái tạo bằng `npm run e2e`, nằm tại `../docs/screens/iphone-r3-*.png` (390×844). Các test nhập từ ảnh đi qua file picker và nén JPEG của bản web. Dòng chữ mờ cần đối chiếu; dòng 0đ bỏ chọn vì contract chỉ nhận số tiền dương. Báo cáo chi tiết có mục Vòng 3 trong `../docs/track-b-report.md`, gồm điểm cần lead thống nhất về số lời tạm tính trong ngăn kéo.

## Vòng 4 · Hỏi AI

`/ask` là hội thoại chung về cửa hàng: bốn câu gợi ý, gõ hoặc nói, link mở sổ, hỏi tiếp và Cuộc hỏi mới. Câu nhập hàng vẫn có kết luận, lý do, dòng tiền và trả sau trong câu trả lời. Hội thoại/input chỉ giữ trong bộ nhớ khi chuyển tab; không lưu AsyncStorage. Đổi shop/user hoặc tải lại app sẽ xóa hội thoại; mỗi request gửi tối đa 20 tin gần nhất tới `POST /api/ai/chat` với bearer.

Mock trả lời bốn chủ đề từ số liệu store hiện tại; thiếu dữ liệu nói rõ, câu ngoài cửa hàng trả fallback. Chạy `EXPO_PUBLIC_MOCK=1 npx expo start --go --clear --port 8081` khi chat backend chưa triển khai. Nhấn Cuộc hỏi mới sẽ bỏ câu trả lời muộn của request trước. Có trạng thái đang trả lời và Thử lại khi lỗi, không nhân đôi câu hỏi. Viewer được hỏi giọng nói nhưng không có link nhập từ ảnh.

E2E: `npm run e2e`; ảnh tại `../docs/screens/iphone-r4-ask*.png`. Kiểm tra ô nhập với viewport 390×600 bổ sung cho 390×844; KeyboardAvoidingView của shell xử lý bàn phím iOS. Chưa xác minh bàn phím/micrô trên iPhone thật trong vòng này. Không thêm package.

`sync:shared` tiếp tục sao chép nguyên contract. Với mock web hiện tại, script bỏ riêng re-export `./round3` của web vì mobile dùng `lib/r3-mock.ts`; không kéo API cookie hoặc phụ thuộc web vào bundle native.
