# Track B — báo cáo bàn giao

Ngày: 28/11/2026. Worktree `/Users/phamduythai/so-no-b`, branch `track-b`.
Hoàn tất B1 → B9, commit riêng từng task. Chỉ chạy chế độ mock, cổng 3101.
Không sửa `lib/contracts.ts`, `lib/core/**`, `lib/server/**`, `app/api/**`.

## Các màn hình và luồng đã làm

- B1: client đủ endpoint có kiểu dữ liệu theo contract, ApiError; mock 6 khách; Amount, RiskBadge, MoneyInput có chip cộng tiền, Sheet có focus trap bằng dialog; nền giấy sáng, xanh lá, cam cho nợ.
- B2: `/login`: email OTP hai bước bằng Supabase browser client; mock có nút Vào bản thử.
- B3: `/`: tổng dư nợ dương, số khách rủi ro cao; tìm không dấu, sắp theo số nợ/tuổi nợ/rủi ro; thêm khách; trạng thái đang tải/lỗi/trống.
- B4: `/customers/[id]`: số dư, gọi điện, lịch sử theo ngày; ghi nợ/nhận tiền, món hàng và thời điểm; trả hết; hủy có lý do và ghi lại; hẹn trả; lấy/sao chép/thu hồi link.
- B5: ghi nhanh bằng chữ hoặc SpeechRecognition tiếng Việt, nhận kết quả tạm thời; sheet xác nhận khách/loại khoản/số tiền trước khi lưu, tạo khách mới khi cần; thông báo và hoàn tác bằng hủy.
- B6: `/customers/[id]/remind`: ba giọng, sửa lời nhắc; Zalo sao chép rồi mở liên kết, SMS, sao chép; gọi logReminder; hiển thị nhãn AI khi usedAi.
- B7: `/s/[token]`: tên tiệm/khách, số dư, lịch sử chỉ đọc, VietQR sinh từ payload; ngân hàng/tài khoản/tên chủ tài khoản/số tiền, nội dung chuyển khoản đọc từ trường EMV 62/08 nếu có. Metadata noindex. Chế độ thật fetch server với no-store; chế độ mock đọc store trong trình duyệt để dùng cùng dữ liệu chủ tiệm khi điều hướng nội bộ.
- B8: `/reports`: tổng nợ, ba nhóm tuổi nợ, danh sách ưu tiên; `/settings`: tên tiệm, ngân hàng, số tài khoản, tên chủ tài khoản viết hoa không dấu, đăng xuất; thanh điều hướng dưới.
- B9: kiểm thử trên Pixel 7 / Mobile Chrome và viewport 360px; ảnh chụp, kiểm tra lỗi JavaScript; bổ sung kiểm thử sửa sai, hẹn trả, chia sẻ và thu hồi.

Chữ cơ sở 16px; nút tối thiểu 44px; ô nhập tối thiểu 48px. Dùng system font hỗ trợ tiếng Việt và formatVnd/formatDay có sẵn. Dynamic params được await trong Suspense theo tài liệu Next.js 16 cài tại repo, tương thích cacheComponents/partialPrefetching hiện có.

## Kiểm tra cuối

| Lệnh | Kết quả |
| --- | --- |
| `npx tsc --noEmit` | Đạt, exit 0 |
| `npm run lint` | Đạt, 0 lỗi / 0 cảnh báo |
| `npm test` | 3/3 kiểm thử mock đạt |
| `npm run e2e` | 4/4 đạt, lần cuối 14,3 giây |
| `git diff --check` | Đạt |

B1 đã chạy test trước khi có mock.ts và thấy lỗi thiếu module; sau triển khai hai test gốc đạt. B9 bổ sung test giữ lịch sử hủy/ghi lại và thu hồi token.

Bốn ca E2E: thêm Chị Mai → nợ 50.000đ → trả 20.000đ → dư 30.000đ → nhắc Rõ ràng → xem QR; tìm không dấu/báo cáo/cài đặt/đăng xuất/link hết hạn ở 360px; xác nhận ghi nhanh và hoàn tác; sửa 185.000đ thành 150.000đ qua hủy + ghi lại, hẹn trả, xem sổ, thu hồi và tạo link mới. Các ca đều kiểm tra không có pageerror. Màn báo cáo 360px được kiểm tra không tràn ngang.

Playwright dùng Chrome đã cài (`channel: 'chrome'`) với cấu hình thiết bị Pixel 7 vì máy chưa có Chromium đúng phiên bản Playwright. Máy khác cần Chrome hoặc đổi channel để dùng Chromium do Playwright cài. Web server do Playwright khởi chạy và đóng sau kiểm thử; kết quả tạm trong `.next/playwright-results/`.
Vitest có cảnh báo cấu hình CommonJS/ESM từ vitest.config.ts của scaffold, không ảnh hưởng test.

## Ảnh chụp

Đường dẫn tương đối từ worktree; ảnh đã commit, có thể tạo lại bằng `npm run e2e`:

- [Trang chủ — Pixel 7](screens/home-mobile.png)
- [Sổ Chị Mai — Pixel 7](screens/customer-mobile.png)
- [Soạn nhắc — Pixel 7](screens/reminder-mobile.png)
- [Sổ công khai và QR — Pixel 7](screens/statement-mobile.png)
- [Báo cáo — 360px](screens/reports-360.png)
- [Cài đặt — 360px](screens/settings-360.png)
- [Đăng nhập — 360px](screens/login-360.png)

## Chạy thử và tích hợp

```sh
cd /Users/phamduythai/so-no-b
NEXT_PUBLIC_MOCK=1 npx next dev -p 3101
```

- Mock lưu trong bộ nhớ của trình duyệt, reset khi tải lại toàn trang/mở tab mới; dữ liệu/link mới hoạt động trong phiên điều hướng nội bộ. `/s/demo` luôn có dữ liệu mẫu ở phiên mới. Đây là mock để dựng UI, chưa dùng cho chia sẻ qua thiết bị khác.
- QR trong mock là payload mẫu có CRC `DEMO`, không dùng chuyển tiền thật. Số dư/tuổi nợ/rủi ro trong mock chỉ mô phỏng đơn giản; FIFO và thuật toán rủi ro thật thuộc Track A.
- Khi tích hợp: tắt NEXT_PUBLIC_MOCK; cấu hình NEXT_PUBLIC_APP_URL và hai biến Supabase công khai như .env.example; thay import BANKS từ lib/client/banks.ts sang lib/core/vietqr.ts khi Track A đã merge và xác nhận hình dạng `{bin, short}`.
- OTP thật, RLS, AI thật, quét VietQR bằng ứng dụng ngân hàng, nhận dạng giọng nói qua micro và mở Zalo/SMS trên thiết bị thật cần kiểm tra ở bước tích hợp; các phần đó không được xác thực bằng E2E mock này.
- Không đề xuất thay đổi contract. Mã QR đã chứa memo nên UI đọc từ payload thay vì thêm trường mới.

## Commit

| Task | Commit | Nội dung |
| --- | --- | --- |
| B1 | `23bc7ec` | typed API client with mock mode and UI primitives |
| B2 | `90a895e` | login page |
| B3 | `8ca7d97` | home with totals, search, sorting |
| B4 | `8d93082` | customer ledger page with entries, void and promises |
| B5 | `c5706b3` | voice/text quick entry with confirmation |
| B6 | `4506b09` | reminder composer with share buttons |
| B7 | `892fdcf` | public customer statement with VietQR |
| B8 | `c53f2f7` | reports and settings |
| B9 | `796a610` | e2e main flow in mock mode; sửa các vấn đề phát hiện khi kiểm thử Next.js 16 và lint |

---

# Đợt cập nhật: phiên ẩn danh và giao diện hồng tím — 28/11/2026

Phần này cập nhật các thông tin đăng nhập, dữ liệu mẫu và ảnh chụp của đợt bàn giao trước, theo `docs/briefs/2026-11-28-no-login-momo-ui.md`.

## Đã làm

- `SessionGate` bọc ứng dụng trong layout: đợi phiên hiện có hoặc gọi `signInAnonymously()` rồi mới mount giao diện chủ tiệm; có màn chờ và nút Thử lại khi lỗi. Các lần mount đồng thời dùng chung một yêu cầu, tránh tạo nhiều user ẩn danh trong Strict Mode. Trang sổ công khai và các route đăng nhập/callback cũ không bị buộc tạo phiên. Mock bỏ qua gate. Luồng chính không có liên kết đăng nhập hoặc nút đăng xuất.
- Sổ mới trong mock khởi đầu trống. Màn chào có hai lựa chọn Bắt đầu sổ mới / Xem thử với dữ liệu mẫu. Lựa chọn đầu mở bảng thêm khách; lựa chọn sau gọi `api.seedDemo()` rồi tải lại tiệm và danh sách. Client thật dùng `POST /api/demo/seed`, trả `DemoSeedResponse` theo contract. Mock seed 6 khách đúng các mức rủi ro mẫu, chỉ chạy một lần khi sổ chưa có khách, trả lỗi 409 nếu đã có dữ liệu.
- Cài `lucide-react` và làm lại toàn bộ giao diện với bộ biến màu trong brief: gradient hồng tím, thẻ trắng bo 16px, nút bo 12px, icon nét, avatar chữ cái, chip/pill và nền xám nhạt. Tên và icon app là Sổ Nợ; không có logo/hình ảnh thương hiệu khác. Chân trang dùng nguyên văn câu ghi nhận dự thi mà brief yêu cầu.
- Trang chủ có số dư trắng trên header gradient, nút mắt ẩn/hiện số, bốn thao tác nhanh nổi trên mép header, tìm kiếm và danh sách khách dạng thẻ. Thanh tab dưới có nút micro giữa mở sheet ghi nhanh; tab Khách hàng cuộn đến danh sách.
- Bảng Ghi nợ/Nhận tiền có bàn phím tự vẽ 3×4 với phím 000 và xóa một số, chip cộng tiền, chọn khách khi mở từ trang chủ và các chi tiết món/ghi chú/thời điểm có thể mở rộng. Nhận tiền giữ nút trả hết. Sau khi lưu, toast chung có Hoàn tác bằng hủy giao dịch; số dư và danh sách được tải lại.
- Trang khách có header gradient, avatar, gọi điện, nhãn rủi ro, bốn thao tác và lịch sử dạng thẻ. Nhắc nợ có segmented control, lời nhắc sửa được trong bong bóng chat, Zalo xanh #0068FF và SMS lớn. Sổ công khai có header gradient, thẻ số dư, VietQR lớn, nút sao chép số tài khoản và lịch sử. Báo cáo/cài đặt dùng cùng bộ thẻ và icon; cài đặt giải thích cách giữ quyền truy cập sổ trên trình duyệt.
- Trạng thái chờ/lỗi/trống có giao diện chung; transition 180ms và skeleton tôn trọng prefers-reduced-motion. CSS đặt chữ cơ sở 16px, nút tối thiểu 44px; số tiền dùng tabular-nums.

## Kiểm tra

- `npx tsc --noEmit`: đạt, exit 0.
- `npm run lint`: đạt, 0 lỗi / 0 cảnh báo.
- `npm test`: 14 file, 63 test đạt; có 3 test session và 4 test mock (khởi đầu trống/seed/409, số dư, tìm không dấu, giữ lịch sử sửa sai và thu hồi link).
- `npm run e2e`: 5/5 ca đạt trên Mobile Chrome, viewport 360×780, deviceScaleFactor 1. Các ca kiểm tra không có lỗi JavaScript, không tràn ngang. Khi chụp ảnh, test cũng kiểm tra các link/nút/summary hiện hữu có vùng bấm tối thiểu 44×44px.
- Năm ca E2E: màn chào → mẫu → ẩn/hiện số → chọn khách và nhập bằng keypad → nợ/trả → nhắc → sao chép → mở QR; sổ mới thật sự trống → thêm Chị Mai → ghi tay và hoàn tác; tìm không dấu → báo cáo/cài đặt không có đăng nhập; tab micro → nhập chữ → xác nhận rồi lưu/hoàn tác; hủy + ghi lại → hẹn trả → thu hồi và tạo link mới.
- `git diff --check`: đạt. Không sửa contract, core, server, API route hoặc proxy của Track A.

Chạy thử với `NEXT_PUBLIC_MOCK=1 npx next dev -p 3101`. Playwright giữ cấu hình cùng cổng, dùng Chrome có sẵn và lưu kết quả tạm trong `.next/playwright-results/`. Cảnh báo CommonJS/ESM của cấu hình Vitest cũ vẫn là cảnh báo không chặn kiểm thử.

## Ảnh mới — đúng 360×780 pixel

Bộ ảnh cũ đã được thay bằng ảnh giao diện mới; bỏ ảnh đăng nhập đã không còn thuộc luồng chính:

- [Màn chào](screens/welcome-360.png)
- [Trang chủ](screens/home-mobile.png)
- [Danh sách khách](screens/customers-360.png)
- [Bảng nhập tiền](screens/entry-360.png)
- [Trang khách](screens/customer-mobile.png)
- [Bảng ghi nhanh](screens/quick-entry-360.png)
- [Soạn lời nhắc](screens/reminder-mobile.png)
- [Sổ công khai và QR](screens/statement-mobile.png)
- [Sao chép số tài khoản](screens/statement-account-360.png)
- [Báo cáo](screens/reports-360.png)
- [Cài đặt](screens/settings-360.png)

Đây là ảnh viewport cố định 360×780, không phải ảnh ghép toàn trang; các nội dung dài vẫn cuộn được. Tái tạo bằng `npm run e2e`.

## Giới hạn và tích hợp với Track A

- Chỉ thực thi app bằng mock trên cổng 3101; không tạo user thật và không gọi endpoint seed thật. SessionGate được kiểm thử qua Supabase client giả; anonymous sign-in, RLS và endpoint seed thật cần kiểm tra sau khi tích hợp Track A.
- Mock vẫn lưu trong bộ nhớ: tải lại toàn trang/mở tab mới sẽ trở về sổ trống. Muốn xem sổ mẫu phải chọn dữ liệu mẫu trước, rồi mở link từ trong phiên điều hướng đó. Thông tin “/s/demo luôn có dữ liệu ở phiên mới” trong báo cáo cũ đã được thay thế bởi luồng chọn mẫu này.
- QR mock vẫn là payload minh họa, không dùng chuyển tiền. Micro thật, Zalo/SMS và quét QR bằng ngân hàng vẫn cần kiểm tra trên thiết bị thật.
- Không đề xuất thay đổi contract. `api.seedDemo()` đã dùng endpoint và kiểu `DemoSeedResponse` có sẵn; phần server seed/proxy do Track A cung cấp.

## Commit đợt này

- `033caab` — phiên ẩn danh và bỏ yêu cầu đăng nhập trong luồng chính.
- `7c85b80` — màn sổ trống, lựa chọn dữ liệu mẫu và client/mock seed.
- `969c8db` — giao diện hồng tím, icon Lucide, thao tác nhanh, keypad và toast hoàn tác.
- `4003406` — E2E luồng mới và 11 ảnh 360×780.

---

# Đợt 2 — UX theo PRD, 28/11/2026

Phạm vi: hoàn tất mục 1–8 trong `docs/briefs/2026-11-28-ux-pass-2-prd.md`, giữ ngôn ngữ hồng tím. Yêu cầu desktop đã được người dùng hủy; đợt này chỉ làm mobile. Toàn bộ app chạy bằng `NEXT_PUBLIC_MOCK=1` trên cổng 3101. Không sửa `lib/contracts.ts`, `lib/core/**`, `lib/server/**`, `app/api/**` hoặc `proxy.ts`.

## Thực hiện theo mục PRD

1. **Ghi nhanh:** tab giữa mở thẳng một sheet, mặc định Nợ; Nợ/Trả/Nói ở đầu. Chọn từ sáu chip khách đang nợ nhiều, tìm không dấu hoặc tạo tên vừa gõ bằng một chạm. Sau khi chọn khách, bộ chọn thu về một dòng Đổi khách để bàn phím 3×4 và nút lưu luôn dễ thấy. Có phím 000, xóa một số, chip cộng tiền; số lớn hiển thị cả ký hiệu đ. Món, ghi chú và thời điểm thu gọn. `data-testid` hỗ trợ đo số chạm.
2. **Giọng nói:** tab Nói ở cùng sheet, có sóng âm khi nghe, trạng thái đang hiểu và hướng dẫn cấp quyền micro/chuyển sang gõ. Kết thúc nghe tự chuyển sang phân tích. Xác nhận giữ nguyên câu trong ngoặc kép và ba trường lớn Khách · Nợ/Trả · Số tiền, sửa ngay tại chỗ. Confidence <0,6 hoặc có warnings làm nổi viền vàng và lý do; vì contract chưa chỉ ra trường bị cảnh báo nên hiện đánh dấu cả ba trường để kiểm tra. Nói lại giữ nguyên dialog. Đã sửa lỗi micro báo lỗi ngay khi start làm trạng thái nghe bị kẹt.
3. **Xác nhận/hoàn tác:** mọi khoản ghi mới bằng tay, giọng nói hoặc ghi lại sau hủy có toast với số tiền và tên khách; nút Hoàn tác tồn tại 6 giây. Hoàn tác gọi void với lý do `Hoàn tác`, giữ lịch sử.
4. **Thu nợ:** khối Cần thu hôm nay tối đa ba khách, ưu tiên hẹn đến hạn/lỡ hẹn, rồi rủi ro cao, rồi nợ cũ. Mỗi dòng có lý do và link Nhắc. Danh sách mặc định sort `risk`, chip tên Cần thu. Thanh tuổi nợ có ba đoạn từ số còn nợ FIFO, tái sử dụng hàm `aging` có sẵn, không sửa core.
5. **Nhắc khéo:** mặc định Nhẹ nhàng. Khách rủi ro cao được gợi ý Rõ ràng bằng chữ, không tự đổi giọng. Lần nhắc gần nhất được lưu localStorage theo UUID khách, chỉ lưu thời điểm/kênh. Trang khách hiện ví dụ Đã nhắc hôm nay qua sao chép. Nhắc lần hai trong 24 giờ hỏi đúng câu xác nhận; hủy xác nhận không chia sẻ hoặc thay nhật ký.
6. **Trả tiền:** VietQR được đưa lên đầu sau header, có tải ảnh PNG, sao chép số tài khoản và nội dung chuyển khoản; có dòng Chuyển xong, tiệm sẽ cập nhật sổ của bạn. Đầu lịch sử hiện tổng nợ và tổng đã trả. QR mock hiện tạo bằng helper VietQR chung với số dư hiện tại, thay payload cố định của báo cáo trước.
7. **Lần đầu:** Bắt đầu sổ mới mở bước bắt buộc nhập tên tiệm; ngân hàng có thể thêm cùng bước hoặc chọn Để sau. Không có ngân hàng thì màn nhắc hiện link thêm tài khoản trong Cài đặt. Trang xem sổ cũng hiện gợi ý khi còn nợ nhưng không có QR; trường hợp số dư 0 cần bổ sung metadata ngân hàng ở backend để phân biệt, xem đề xuất bên dưới.
8. **Chất lượng:** giữ chữ ≥16px và vùng bấm ≥44px, nhãn tiếng Việt cho nút icon, reduced-motion tắt sóng âm/chuyển động. Điều chỉnh màu chữ nợ, chữ phụ, nền nút nhận tiền và đầu sáng gradient để các cặp chữ quan trọng đạt AA ≥4,5:1; icon hồng sáng vẫn giữ màu nhấn. Unit test đọc màu từ CSS và kiểm tra cả 21 điểm trên gradient cùng các cặp chip/nút/tiền.

## Hai lỗi từ ảnh và chân trang

- Đo chiều cao thực của tab bằng ResizeObserver, đặt biến `--tab-height`. Mọi trang có padding dưới bằng chiều cao tab + safe-area + khoảng thở; toast và điểm cuộn cũng dùng cùng biến. Trang public không có tab sẽ dùng chiều cao 0.
- Lời nhắc mock lấy số dư mới nhất từ `mock.getCustomer` sau khi lấy link. Unit test kiểm tra cả ba giọng sau nợ 85.000đ, trả 20.000đ và hoàn tác; kiểm tra trường số tiền của payload QR cũng khớp 65.000đ. E2E kiểm tra nợ 185.000đ → thêm 85.000đ → trả 20.000đ → lời nhắc và sổ cùng là 250.000đ.
- Chân trang giữ nguyên: “Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo”. E2E cuộn cuối trang chủ và trang xem sổ, kiểm tra cả dòng nằm trong viewport và phía trên thanh tab nếu có; có ảnh riêng cho hai trang này.

## Kết quả kiểm tra cuối

| Kiểm tra | Kết quả |
| --- | --- |
| `npx tsc --noEmit` | Đạt |
| `npm run lint` | Đạt, 0 lỗi / 0 cảnh báo |
| `npm test` | 21 file, 80 test đạt |
| `npm run e2e` | 7/7 đạt, lần cuối 25,7 giây |
| Ghi nhanh trong E2E mock | Đúng 3 chạm, 531ms từ lúc sheet sẵn sàng đến toast; không tính gõ số |
| Ảnh | 15 PNG, mọi ảnh đúng 360×780 pixel |
| `git diff --check` | Đạt |

Con số thời gian là đo tự động với mock trên máy này, không phải kết quả nghiên cứu thao tác của người dùng. Mục tiêu giọng nói ≥80% không sửa chưa được đo thống kê trên micro/thiết bị thật; E2E giả lập transcript kiểm chứng luồng xác nhận, cảnh báo, sửa, nói lại, lỗi quyền và reduced-motion.

Bảy ca E2E: luồng ba chạm và khớp số dư/QR/chân trang; thiết lập tiệm và tạo khách trong sheet khi chưa có ngân hàng; transcript giả lập và sửa tại chỗ/nói lại/hoàn tác; lỗi quyền micro và reduced-motion; toast 6 giây cùng xác nhận nhắc trong 24 giờ; tìm không dấu/tuổi nợ/giọng gợi ý/báo cáo/cài đặt; hủy + ghi lại và hẹn trả. Bộ kiểm thử vẫn kiểm tra không có pageerror, không tràn ngang và các điểm chạm trong ảnh ≥44×44px.

Vitest còn cảnh báo CommonJS/ESM từ cấu hình scaffold, không ảnh hưởng kết quả.

## Ảnh cập nhật

- [Màn chào](screens/welcome-360.png) · [Thiết lập tiệm](screens/shop-setup-360.png)
- [Trang chủ và Cần thu hôm nay](screens/home-mobile.png) · [Danh sách và tuổi nợ](screens/customers-360.png)
- [Ghi nhanh và đủ bàn phím](screens/entry-360.png) · [Trang khách](screens/customer-mobile.png)
- [Tab Nói](screens/quick-entry-360.png) · [Xác nhận câu đã nghe](screens/voice-confirm-360.png)
- [Nhắc và nút Sao chép trên tab](screens/reminder-mobile.png)
- [VietQR đầu trang](screens/statement-mobile.png) · [Thao tác chuyển khoản](screens/statement-account-360.png)
- [Chân trang chủ](screens/home-footer-360.png) · [Chân trang xem sổ và tổng lịch sử](screens/statement-footer-360.png)
- [Báo cáo](screens/reports-360.png) · [Cài đặt](screens/settings-360.png)

Ảnh là viewport 360×780, không ghép toàn trang. Hai ảnh chân trang chủ động cuộn đến cuối để chứng minh không bị thanh tab che. Chạy lại bằng `npm run e2e` trên Chrome có sẵn, mock cổng 3101.

## Đề xuất dữ liệu backend — chưa áp dụng

Không đổi contract trong đợt này. Để tránh nhiều request và bỏ dữ liệu nhắc chỉ có ở trình duyệt, đề xuất lead bổ sung:

```ts
// Bổ sung cho CustomerSummary hoặc một endpoint tổng hợp trang chủ:
aging: Aging;
lastEntryAt: string | null;
nextPromiseDueDate: string | null;
missedPromiseCount: number;
lastReminder: { createdAt: string; channel: Channel } | null;

// Bổ sung cho Statement để phân biệt chưa có ngân hàng và đã trả hết:
bankConfigured: boolean;

// Tùy chọn cho ParseEntryResponse, nếu muốn đánh dấu đúng từng trường:
warningFields?: ('customer' | 'kind' | 'amount')[];
```

Hiện tại UI tải chi tiết khách ở nền để lấy promises và entries cho ưu tiên/tuổi nợ; dữ liệu đó chưa có đủ trong danh sách summary. Các request này không chặn việc mở bảng ghi nhanh. LocalStorage của lần nhắc chỉ phản ánh thao tác trên trình duyệt này, không đồng bộ sang thiết bị khác. `Statement.vietqr === null` còn có nghĩa số dư ≤0 nên chưa thể biết chắc thiếu ngân hàng trong trường hợp đó.

Mock vẫn là store trong bộ nhớ, reset khi tải lại toàn trang; public link mới được kiểm thử qua điều hướng nội bộ cùng phiên. Chưa chạy app với user/Supabase thật, gửi Zalo/SMS thật hoặc thực hiện thanh toán thật trong đợt này.

## Commit đợt 2

- `ee46256` — khoảng đệm tab/safe-area và số dư mock hiện tại.
- `8328fb6` — luồng ba chạm, xác nhận giọng nói cùng sheet và toast 6 giây.
- `5452c92` — Cần thu hôm nay, sort mặc định và thanh tuổi nợ.
- `30911ae` — nhật ký nhắc cục bộ, xác nhận trong 24 giờ và gợi ý giọng.
- `444e087` — thiết lập tên tiệm và ngân hàng tùy chọn.
- `679d5f8` — thao tác QR, tổng lịch sử và kiểm tra tương phản AA.
- `138444a` — bàn phím vừa màn hình, sửa trạng thái micro khi bị từ chối và chuẩn hóa mã đã sửa.
- `746d54b` — E2E đợt 2 và bộ ảnh 360×780, gồm hồi quy chân trang.


---

# Modebt SME — 29/11/2026

Phần này thay thế mô tả giao diện, bộ mẫu và kết quả kiểm tra của các đợt cũ ở trên. Triển khai theo Global + Track B của `docs/briefs/2026-11-29-modebt-sme-build.md` và chín artboard `design/canvas/project/SME-*.dc.html`. Đã dựng bản xem trước bằng `python3 design/canvas/preview.py` và đối chiếu ảnh desktop/mobile. Không chỉnh sửa canvas gốc.

## Giao diện và hành vi

- Modebt xuyên suốt tên app, metadata, logo SVG, icon và tên ảnh tải xuống. Font Be Vietnam Pro tự lưu tại `public/fonts`, kèm giấy phép OFL; không cần tải font từ Google khi chạy app. Sidebar tím đậm 248px trên desktop; dưới 840px dùng menu gọn, xếp cột và bảng cuộn trong thẻ. Không kéo giãn bố cục điện thoại thành desktop. Chữ cơ sở 16px, vùng bấm tối thiểu 44px, hỗ trợ reduced-motion và nhãn cho nút icon.
- `/`: Sổ cuối ngày, hai chỉ số chưa thu/cần trả, khách cần liên hệ, lịch trả tiền hàng, tuổi khoản chưa thu và đối chiếu khách. Sổ trống có Mở sổ, nhập tên tiệm, thêm ngân hàng hoặc Để sau, và dữ liệu mẫu. Giữ SessionGate ẩn danh của phiên trước.
- `/customers` và `/customers/[id]`: bảng tìm kiếm không dấu, bộ lọc và sổ chi tiết; giao dịch, hẹn thanh toán, chia sẻ/thu hồi link, hủy và ghi lại. `/suppliers` và `/suppliers/[id]`: danh sách theo hạn, các kỳ cần trả, nhập hàng chịu và ghi đã trả; không có thao tác gửi lời nhắc hoặc chia sẻ bản đối chiếu nhà cung cấp.
- Hộp thoại ghi giao dịch có Khách mua chịu / Nhận tiền / Nhập hàng chịu. Khi mở Ghi đã trả từ nhà cung cấp có loại payout tương ứng. Hạn trả 7/15/30 ngày hoặc chọn ngày, chọn đúng loại đối tác, số dư sau ghi, tạo đối tác mới và chi tiết thu gọn. Ghi giọng nói giữ bước xác nhận/sửa trước khi lưu; toast có hoàn tác 6 giây. Phím N mở ghi, Esc đóng dialog, `/` tìm đối tác; không chiếm phím khi đang nhập liệu.
- `/customers/[id]/remind`: vùng soạn và điện thoại xem trước hai cột, lời mở “Kính gửi”/“quý khách”, mặc định Nhẹ nhàng, gợi ý giọng cho khách rủi ro cao, lời nhắc dùng số dư hiện tại. Sao chép/Zalo/SMS giữ xác nhận khi nhắc lại trong 24 giờ và nhật ký cục bộ.
- `/reports`: chưa thu/cần trả/đến hạn 7 ngày/chênh lệch, tuổi khoản chưa thu, ưu tiên liên hệ, lịch trả và đối chiếu. `/settings`: thông tin tiệm/ngân hàng, xem trước mã từ dữ liệu đang nhập. `/s/[token]`: bản đối chiếu chỉ đọc, mã thanh toán, lưu PNG, sao chép tài khoản/nội dung, tổng mua chịu/đã thanh toán và lịch sử thật. Trang public không có menu sổ riêng; metadata noindex.
- Giữ nguyên chân trang dự thi. Giao diện không dùng từ “nợ” hoặc “VietQR”; tên/biểu tượng Modebt dùng asset đã chốt.

## Mock và tích hợp

Mock khởi đầu trống, seed 6 khách và 4 nhà cung cấp; API client nhận role/sort/dueDate/Reports theo contract hiện có. Tổng chưa thu 730.000đ, tuổi khoản chưa thu 190.000 / 240.000 / 300.000đ. Tổng cần trả 2.650.000đ, trong 7 ngày 1.450.000đ. Thành Công có hai kỳ 600.000đ: lô 1.000.000đ đã trả một phần 400.000đ và lô mới 600.000đ. Payout trừ kỳ hạn sớm nhất trước; hoàn tác khôi phục lịch. Ngày mẫu tính tương đối theo hôm nay: ở ngày 29/11, kỳ +3 ngày là 02/12, +15 ngày là 14/12; khác ngày cố định trên artboard nhưng giữ đúng khoảng hạn theo brief.

Mock tạo payload QR từ dữ liệu ngân hàng và số dư hiện tại bằng helper chung; giao diện vẫn ghi rõ đây là mã mẫu minh họa. Chưa xác nhận chuyển tiền thật, micro thật hoặc gửi Zalo/SMS trên thiết bị thật. Store trong bộ nhớ reset khi tải lại toàn trang; link được kiểm tra bằng điều hướng nội bộ trong cùng phiên.

Backend Track A đã được merge từ main qua `907eeac` để đồng bộ code theo contract mở rộng và chạy kiểm tra toàn repo. Không tự sửa contract/core/server/API/supabase: `git diff main --name-only -- lib/contracts.ts lib/core lib/server app/api supabase` rỗng. Không apply migration, không gọi Supabase/seed thật, không deploy. Lead tiếp tục kiểm tra backend thật và triển khai theo brief.

Các giới hạn/đề xuất dữ liệu, chưa đổi contract:

- “Đặt nhắc trước hạn” lưu lựa chọn trong localStorage, hiện cảnh báo cho chủ tiệm khi mở sổ trước hạn hai ngày hoặc quá hạn. Không có lịch gửi nền hay thông báo hệ điều hành; muốn đồng bộ đa thiết bị/công việc nền cần backend lưu preference và tác vụ nhắc.
- Contract parse-entry hiện chưa có `dueDate` trong kết quả ParsedEntry. UI lấy “hẹn N ngày” từ transcript ban đầu, cho xem/sửa hạn trước khi lưu; đề xuất lead thêm `dueDate?: string | null` để dùng kết quả AI có cấu trúc.
- Nhật ký nhắc chỉ có lần gần nhất trên trình duyệt này; không dựng các dòng lịch sử giả trong artboard. Muốn lịch sử đồng bộ cần endpoint đọc nhật ký. `bankConfigured` cho Statement vẫn là đề xuất cũ để phân biệt số dư 0 và chưa cài ngân hàng.

## Kiểm tra cuối

| Lệnh/kiểm tra | Kết quả |
| --- | --- |
| `npx tsc --noEmit` | Đạt, exit 0 |
| `npm run lint` | Đạt, không lỗi/cảnh báo |
| `npm test` | 26 file, 94 test đạt |
| `npm run e2e` | 8/8 đạt trên hai project SME Desktop và SME Mobile |
| `git diff --check` | Đạt |
| Ảnh | 18 PNG: chín màn × 1440×900 và 390×844 |

E2E dùng Chrome đã cài, mock cổng 3101, kiểm tra pageerror, không tràn ngang và vùng bấm >=44×44px khi chụp. Bốn ca chạy trên mỗi kích thước: chín màn và số liệu; mua chịu → nhập hàng có hạn → payout/hoàn tác → nhận tiền → nhắc 24 giờ → đối chiếu/PNG/clipboard; mở sổ mới → thêm khách/tìm không dấu/phím tắt; transcript nhà cung cấp → xác nhận hạn → lưu/hoàn tác. Unit bổ sung seed/role/số dư/lịch FIFO/chỉnh sai/QR/lời nhắc, tương phản và mốc nhắc trước hạn.

Vitest vẫn phát cảnh báo cấu hình CommonJS/ESM có sẵn từ scaffold; toàn bộ test đạt. Chưa thay cấu hình module toàn repo trong phạm vi UI.

Chạy lại: `NEXT_PUBLIC_MOCK=1 npx next dev -p 3101`, hoặc `npm run e2e` để Playwright khởi động/tái sử dụng server mock cùng cổng. Các ảnh cũ trước đợt SME được giữ làm lịch sử; bộ bàn giao hiện tại dùng tiền tố `sme-`:

| Màn | Desktop 1440×900 | Mobile 390×844 |
| --- | --- | --- |
| Mở sổ | [Ảnh](screens/sme-welcome-desktop.png) | [Ảnh](screens/sme-welcome-mobile.png) |
| Sổ cuối ngày | [Ảnh](screens/sme-overview-desktop.png) | [Ảnh](screens/sme-overview-mobile.png) |
| Khách hàng | [Ảnh](screens/sme-customers-desktop.png) | [Ảnh](screens/sme-customers-mobile.png) |
| Ghi giao dịch | [Ảnh](screens/sme-entry-desktop.png) | [Ảnh](screens/sme-entry-mobile.png) |
| Nhà cung cấp | [Ảnh](screens/sme-suppliers-desktop.png) | [Ảnh](screens/sme-suppliers-mobile.png) |
| Nhắc thanh toán | [Ảnh](screens/sme-remind-desktop.png) | [Ảnh](screens/sme-remind-mobile.png) |
| Báo cáo | [Ảnh](screens/sme-reports-desktop.png) | [Ảnh](screens/sme-reports-mobile.png) |
| Cài đặt | [Ảnh](screens/sme-settings-desktop.png) | [Ảnh](screens/sme-settings-mobile.png) |
| Bản đối chiếu | [Ảnh](screens/sme-statement-desktop.png) | [Ảnh](screens/sme-statement-mobile.png) |

## Commit Modebt SME

- `7998701` — mock phải thu/phải trả, nhà cung cấp và lịch trả.
- `de4e793` — thương hiệu Modebt, font local và khung SME responsive.
- `b8caafa` — Sổ cuối ngày, báo cáo và mở sổ.
- `80d1fca` — sổ khách/nhà cung cấp, hộp thoại ghi giao dịch theo role.
- `ef2e3aa` — nhắc, bản đối chiếu và thông tin cửa hàng.
- `5281404` — từ ngữ và giấy phép font.
- `907eeac` — đồng bộ backend Track A từ main.
- `f49d337` — hoàn thiện nhập tiền/sidebar/nhắc trước hạn, chuẩn hóa mã giao diện.
- `99be960` — e2e desktop/mobile và 18 ảnh SME.
- Commit tài liệu kế tiếp — báo cáo bàn giao Modebt SME (phần này).
