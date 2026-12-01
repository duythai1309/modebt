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

---

# Modebt iPhone — Expo, 29/11/2026

Phạm vi mới theo Global + Track B trong `docs/briefs/2026-11-29-modebt-iphone-app.md`. App độc lập trong `mobile/`; đã đọc tài liệu Expo SDK 58, Expo Router, audio/font/file system và Supabase React Native trước triển khai. Đã chạy `python3 design/canvas/preview.py`, chụp/xem cả 9 artboard `iPhone-*.dc.html`. Không sửa thiết kế gốc.

## Đã triển khai

- Expo SDK 58.1.0 / React Native 0.88.1 / TypeScript / Expo Router, dùng native module có trong Expo Go. Logo Modebt, icon app và hình minh họa lấy đúng asset đã chốt. Momo Trust Sans 400/500/600/700/800 đóng gói local bằng expo-font, kèm OFL.
- Đủ 9 màn: Sổ hôm nay, Khách hàng, Ghi bằng giọng nói, Nhà cung cấp, Báo cáo, Nhắc thanh toán, Đang nghe, Kiểm tra khoản ghi, Nhập bằng tay. Thanh dưới có đúng Hôm nay / Khách / Ghi giọng nói / Cần trả / Báo cáo; nút giọng nói nổi bật. Có thêm màn mở sổ, lịch sử đối tác và thông tin cửa hàng để các thao tác đi hết luồng.
- Giữ màu, thẻ bo tròn, gradient, khoảng cách và hình minh họa của artboard. Các nhãn nhỏ trong thiết kế được tăng lên tối thiểu 16px theo Global; do đó một số khối cao hơn bản canvas. Dùng safe area iPhone, vùng chạm >=44pt, cuộn riêng nội dung phía trên tab, KeyboardAvoidingView, nhãn truy cập và sóng âm tôn trọng reduced-motion. Chân trang giữ nguyên câu dự thi; không dùng “nợ”/“VietQR” trên UI.
- Phiên Supabase ẩn danh: dùng publishable key, AsyncStorage giữ phiên, chia sẻ một yêu cầu sign-in đồng thời, refresh token theo AppState. Từng API request lấy bearer token hiện tại. Mock bỏ qua auth và mọi request backend. Cấu hình công khai từ `.env.local` root đã được sao chép đúng hai biến vào `.env.local` mobile được gitignore; không đọc/copy service role vào app.
- API client mặc định `https://tomorrow.io.vn`, đổi bằng `EXPO_PUBLIC_API_URL`; hỗ trợ JSON và multipart audio không ép Content-Type/boundary. Có timeout và thông báo lỗi, giữ mã lỗi API. Sổ mới có hai lựa chọn, đặt tên tiệm và thêm ngân hàng sau; dữ liệu mẫu gọi endpoint seed khi dùng backend thật.
- Ghi thật: expo-audio xin quyền, ghi m4a tối đa 60 giây / 4 MB → transcribe → parse → kiểm tra/sửa loại khoản, đối tác, số tiền và hạn trả → xác nhận mới POST entries. Có Nhập bằng tay, Nói lại, hủy, dừng khi rời app và dọn file tạm. Ghi bằng tay cũng đi qua bước kiểm tra. Tạo khách/NCC mới là thao tác xác nhận riêng; chặn sai role, số tiền không hợp lệ và ngày không tồn tại. Khoản lưu có toast/hoàn tác 6 giây bằng void, không xóa lịch sử.
- Nhắc thanh toán dùng số dư thật, lời mở Kính gửi/quý khách, đổi giọng, sửa nội dung. Zalo/tin nhắn mở share sheet native; sao chép bằng expo-clipboard. Chỉ ghi log sau khi share hoàn tất hoặc copy thành công; hủy không ghi log. Nhắc lại trong 24 giờ cần xác nhận. Link thật mở bản đối chiếu web; nút mở link tắt trong mock, có lời giải thích mẫu.

## Mã dùng chung và mock

`scripts/sync-shared.mjs` chỉ đọc root và sinh `mobile/shared/`: contract nguyên nội dung, ba helper thuần và mock SME hiện có. Mock thay import nội bộ, UUID sang expo-crypto và origin link mẫu; không tự sửa thuật toán web/core. `npm run check:shared` kiểm tra bản sinh khớp nguồn. Mobile adapter bổ sung transcribe mẫu, số tiền bằng chữ và ParsedEntry.dueDate. Vì vậy không cần Metro đọc module/React ở ngoài package mobile và không tạo hai bản contract được sửa độc lập.

Seed cùng web: 6 khách, 4 nhà cung cấp; chưa thu 730.000đ, cần trả 2.650.000đ, trong 7 ngày 1.450.000đ, chênh lệch 1.920.000đ. Ngày hạn tương đối theo hôm nay; lô Thành Công còn 600.000đ ở kỳ gần nhất, payout trừ hạn sớm trước và void khôi phục lịch. Mock bắt đầu trống và reset khi reload app. Câu transcribe mock cố định được ghi rõ “Mẫu minh họa”; mock không bật micrô, nhưng vẫn thực hiện parse/kiểm tra/sửa/lưu/hoàn tác.

Root chỉ thay `tsconfig.json` và `eslint.config.mjs` để kiểm tra app Next và package Expo độc lập. `git diff f3b18fe --name-only -- lib/contracts.ts lib/core lib/server app supabase` rỗng. Không thay backend, contract, Supabase hoặc root app; không deploy backend hay tạo phiên Supabase thật trong kiểm thử.

## Kiểm tra cuối

| Kiểm tra | Kết quả |
| --- | --- |
| Mobile `npm run check:shared` | Đạt, bản sinh khớp nguồn |
| Mobile `npm test` | 5 file, 14 test đạt |
| Mobile `npm run typecheck` | Đạt, tsc exit 0 |
| Mobile `npm run lint` | Đạt, không lỗi/cảnh báo |
| Mobile `npx expo-doctor` | 20/20 kiểm tra đạt |
| Mobile `npx expo start --web --port 8081` | Metro khởi động, app chạy được bằng mock |
| Mobile `EXPO_PUBLIC_MOCK=1 npx expo export -p web` | Đạt |
| Mobile `EXPO_PUBLIC_MOCK=1 npx expo export -p ios --output-dir .expo/native-export` | Đạt, bundle Hermes iOS sinh thành công |
| Mobile `npm run e2e` | 5/5 đạt trên bản web export, 390×844 |
| Root `npx tsc --noEmit`, `npm run lint` | Đạt |
| Root `npm test` | 26 file, 95 test đạt |
| `git diff --check` | Đạt |

Unit kiểm tra bearer/JSON/multipart/lỗi mạng, số VND/ngày Việt Nam, seed/FIFO/role/hoàn tác/lời nhắc, session lưu sẵn/concurrent sign-in/retry và chia sẻ/hủy/log lỗi. E2E kiểm tra 9 màn; giọng nói mẫu → sửa → lưu → hoàn tác/hủy; nhập hàng có hạn → lịch trả → payout → copy/nhắc 24 giờ; mở sổ mới/tạo khách; share sheet giả lập hủy rồi thành công. Mỗi ca kiểm tra pageerror/console error và không tràn ngang; khi chụp kiểm tra vùng chạm >=44px, đợi heading route và font sẵn sàng. Chân trang chủ và màn nhắc được cuộn kiểm tra nằm trong viewport phía trên tab.

Vitest root vẫn có cảnh báo cấu hình CommonJS/ESM cũ; mobile dùng cấu hình `.mts` riêng. Các kiểm tra trên đều đạt. Ảnh được chụp từ web export Expo, không phải ảnh simulator/native; chưa có kết quả chạy trên iPhone thật.

## Ảnh 390×844

- [Sổ hôm nay](screens/iphone-overview.png)
- [Khách hàng](screens/iphone-customers.png)
- [Ghi bằng giọng nói](screens/iphone-entry.png)
- [Nhà cung cấp](screens/iphone-suppliers.png)
- [Báo cáo](screens/iphone-reports.png)
- [Nhắc thanh toán](screens/iphone-remind.png)
- [Đang nghe](screens/iphone-listening.png)
- [Kiểm tra khoản ghi](screens/iphone-review.png)
- [Nhập bằng tay](screens/iphone-manual.png)

## Chạy trên iPhone và việc tích hợp

Xem đầy đủ tại [mobile/README.md](../mobile/README.md). Bắt đầu:

```sh
cd /Users/phamduythai/so-no-b/mobile
npm ci
EXPO_PUBLIC_MOCK=1 npx expo start --go --port 8081
```

Mở Expo Go hỗ trợ SDK 58, cùng mạng với máy tính, quét QR Metro bằng Camera. Bản clone mới copy `.env.example` thành `.env.local`. Khi Track A đã triển khai bearer/transcribe, điền URL/key Supabase công khai và chạy `EXPO_PUBLIC_MOCK=0 npx expo start --go --clear --port 8081` để dùng backend thật.

Lead cần thử micrô thật, quyền hệ thống và share sheet/Zalo/SMS trên iPhone, cùng anonymous bearer/transcribe/backend thật sau tích hợp. Bản Expo Go dùng lời xin quyền của Expo Go; câu giải thích tiếng Việt có trong UI, còn `NSMicrophoneUsageDescription` trong config áp dụng khi build app riêng. Không cần module native ngoài Expo Go.

Không sửa contract. Hai giới hạn cần lưu ý khi tích hợp: `channel` của reminders chỉ phản ánh nút Zalo/SMS được chọn (share sheet không đảm bảo người dùng chọn đúng ứng dụng hoặc đã giao tin); dấu nhắc trong 24 giờ nằm trên thiết bị này qua AsyncStorage. Muốn đồng bộ đa thiết bị cần endpoint đọc lần nhắc gần nhất. Lịch hẹn hôm nay tải từ chi tiết khách vì summary chưa có promises; backend tổng hợp sẽ giảm request. Transcript thật chỉ hiện sau khi dừng và transcribe, vì endpoint hiện không stream nhận dạng trực tiếp.

## Commit iPhone Expo

- `82d029d` — Expo 58, font/assets, contract sinh chung, anonymous bearer client và SME mock, unit API/format/mock.
- `4f3e48b` — khung iPhone, tab dưới, mở sổ, các sổ và nhập tay.
- `9d07ea8` — ghi âm/transcribe/parse/kiểm tra/xác nhận, hoàn tác và giới hạn audio.
- `53ededf` — share sheet, clipboard, nhắc 24 giờ và unit chia sẻ.
- `eb3d503` — dọn draft khi hủy/nói lại, tạo đối tác trong sổ có sẵn và lỗi phiên tiếng Việt.
- `844229a` — session/e2e và 9 ảnh 390×844; e2e cuối 5/5 đạt trong 39,3 giây.
- Commit tài liệu kế tiếp — hướng dẫn Expo Go và báo cáo iPhone (phần này).

---

# Sửa QA iPhone với backend thật — 29/11/2026

Ảnh nguồn của lead: `docs/qa/iphone-real-backend-2026-11-29.png` (giữ nguyên, không thêm vào commit của Track B).

- `22fed0a`: tách việc tạo draft thành helper thuần. Duyệt candidates theo thứ tự backend trả về, chọn ID và tên chuẩn đầu tiên có đúng role theo kind; không lấy tên nghe sai để ghi đè candidate. Trước khi mở màn kiểm tra, tải lại danh sách đúng role để tránh dùng danh sách cũ. Khi chọn lại cùng loại khoản, hoặc chuyển credit/payment hay purchase/payout trong cùng vai trò, giữ đối tác đang chọn; đổi sang vai trò khác mới bỏ chọn. Chỉ purchase có hạn trả; payment/credit/payout không hiển thị/đòi ngày trả, thông báo lỗi cũng không nhắc ngày trả.
- `6052698`: khi không có lời hẹn đến hạn hôm nay, vẫn giữ dòng thông báo và hiển thị khách đầu tiên còn số dư dương, đúng role customer trong `reports.collectFirst`, cùng số dư, lý do và nút Soạn lời nhắc. Nếu sổ có khách nhưng không còn khoản cần nhắc, dẫn tới sổ khách; không gọi thao tác đó là Ghi khoản đầu tiên.

Kiểm tra cuối trong `mobile/`: **23 unit test / 6 file đạt; tsc đạt; lint đạt, không cảnh báo; 7/7 e2e mock đạt (51,8 giây); git diff --check đạt**. Unit bao gồm tên “Ăn cơm bìm dân”, candidate Quán cơm Bình Dân, confidence 0,94; kiểm tra thứ tự candidate, lọc role cho cả bốn kind, cùng role giữ đối tác và hạn chỉ có ở purchase. Mock có fixture chọn bằng `EXPO_PUBLIC_MOCK_MISHEARD=1`. E2E mới đi từ câu nghe sai tới khách được chọn sẵn, chọn lại Nhận tiền/chuyển Bán chịu rồi Nhận tiền, lưu 70.000đ không cần ngày trả; ca thứ hai thanh toán hết khoản hẹn rồi kiểm tra fallback Quán cà phê Góc Phố 330.000đ · Lỡ hẹn 2 lần và mở lời nhắc đúng khách/số dư.

E2E chạy server riêng ở **8084**, export vào `.expo/e2e-web`, không dùng lại server 8082 của lead hay ghi đè `dist/` backend thật. Hai ảnh mẫu bị fixture nghe sai ghi lại đã được khôi phục về bản thiết kế đã bàn giao; không đổi bộ ảnh SME/iPhone gốc trong sửa này.

Kiểm tra thực tế bằng Expo web ở **8083**, `EXPO_PUBLIC_MOCK=0`, API `http://localhost:3100`, Chrome riêng có `--disable-web-security` và micrô giả lập. Không đổi `.env.local` hoặc dừng backend 3100. Tạo phiên ẩn danh riêng và seed sổ riêng, không dùng phiên của lead:

1. Thử nguyên câu nghe sai: backend AI lần này trả `customerName:null`, `candidates:[]` (khác response trong ảnh QA). UI để chọn/thêm đối tác trong trường hợp này là đúng; trường hợp có candidate như QA được kiểm tra bằng fixture ổn định ở unit/e2e.
2. Thử câu “Quán cơm Bình Dân trả bảy mươi nghìn.”: gọi **parse-entry thật**, trả candidate Bình Dân đứng đầu; app chọn đúng khách và giữ lựa chọn khi chọn lại Nhận tiền. **POST entries thật trả 200**, payment 70.000đ, source voice, không có dueDate; hoàn tác bằng API thật thành công. Không có pageerror. Khoản thử đã void, số dư trở lại ban đầu.
3. Backend không có hẹn hôm nay nhưng có collectFirst: thấy Quán cà phê Góc Phố 330.000đ, Lỡ hẹn 2 lần, mở lời nhắc thật đúng khách/số dư thành công.

Bước transcribe của kiểm tra web thật được thay bằng transcript cố định để kiểm tra UI một cách lặp lại; không coi đây là xác minh âm thanh/iPhone thật hoặc endpoint transcribe. Cờ tắt web security chỉ nằm trong trình duyệt QA, không thêm vào app. Không sửa contract, root app, core, server hoặc Supabase.

---

# Vòng 3 — Modebt iPhone, 29/11/2026

Đã reset `track-b` về `main` tại `d441337` đúng brief, giữ nguyên `docs/qa/`. Phạm vi: Global + Track B của `2026-11-29-modebt-round3-build.md`. Đã chạy preview.py, đọc NEW-FEATURES/design brief và xem đủ 11 artboard mới cùng Overview. Không làm iPhone-Login/OTP theo quyết định ngoài phạm vi.

## Đã làm

- Chụp sổ/duyệt và hóa đơn: Expo ImagePicker mở máy ảnh hoặc thư viện, ImageManipulator chuyển JPEG và giảm kích thước đến <=4 MB trước multipart `image`/`kind`. Có hủy, lỗi quyền, thử lại, mẫu offline. Kết quả AI sửa từng tên/số tiền/ngày/loại khoản/dòng hàng, bỏ dòng không dùng; dòng mờ cần xác nhận đối chiếu trước khi gửi import. Sửa tên bỏ ID ghép cũ để không ghi vào nhầm đối tác. Invoice giữ loại nhập hàng chịu, sửa hạn trả và từng dòng hàng. Import một lần sau duyệt; mock kiểm tra toàn bộ trước khi thay đổi dữ liệu.
- Ngăn kéo: tiền mặt/tài khoản, nhập nhanh và đếm theo chín mệnh giá; ba phần dự trữ/vốn/lời, thiếu tiền trả hàng. Lời lỗ: chọn tháng, doanh thu/giá vốn/chi phí, lưu cả ba, tháng trước thiếu dữ liệu hiển thị rõ. Input tiền không âm, nguyên VND, chặn âm/không hợp lệ/vượt 10 tỷ.
- Hỏi nhập hàng bằng gõ hoặc cùng luồng expo-audio → transcribe hiện có; câu hỏi chuyển sang ask-buy, không tạo entry. Có nhãn AI, lý do, khoản gợi ý, từ chối/hỏi lại và biểu đồ 14 ngày; khoản khách hẹn không cộng thành tiền đang có. Paylater là thông tin để cân nhắc, phần còn lại theo kết quả hỏi, hạn mức/phí/lãi `[Đang cập nhật]`, có Tìm hiểu thêm và Để sau; không tự đăng ký hoặc duyệt dịch vụ.
- Tiền về: danh sách chờ, khoản khớp chắc chọn sẵn khách nhưng vẫn phải xác nhận; khoản CK chọn khách hoặc Không phải tiền của khách. Confirm tạo payment source bank; toast hoàn tác gọi void, mock đưa khoản trở lại chờ. Có giả lập tiền về chỉ trong mock/sổ mẫu. Không nối ngân hàng hoặc tự gạch sổ.
- Lịch trả nhóm tuần, chỉ chủ tiệm bật nhắc cục bộ. Xin quyền và giải thích tiếng Việt; đặt từng nhắc lúc **08:00 Asia/Ho_Chi_Minh, một ngày trước hạn**, bỏ lịch đã qua, gộp cùng đối tác/ngày, thay lịch khi sổ cập nhật và hủy khi tắt/quyền không phải owner. Không dùng push token. Web không giả vờ bật thành công mà hướng dẫn dùng iPhone/Expo Go. Tóm tắt tuần lấy tiền đã nhận/mua chịu/đã trả, ưu tiên liên hệ, hạn và các mục cần kiểm tra từ API.
- Sổ dùng chung: danh sách máy/quyền/lần vào, owner tạo mã 6 số dùng một lần trong 24 giờ, sao chép/chia sẻ, đổi editor/viewer và xác nhận thu hồi. Chủ tiệm không thể bị đổi/xóa. Màn vào sổ bằng mã cho máy mới/sổ trống. Lịch sử đọc createdByLabel của entry thật, không dựng lịch sử nếu thiếu metadata.
- Viewer: ẩn tab/thao tác ghi, chụp/import, gạch sổ, nhập số liệu, mời/quản lý máy; chặn trực tiếp route ghi. Thông tin cửa hàng chỉ owner sửa. Mock cũng từ chối ghi khi viewer, owner-only cho quản lý thành viên/shop. Backend RLS vẫn là lớp thực thi quyền thật của Track A.
- Hôm nay thêm công cụ, tiền về chờ và tuần; Entry thêm Chụp hóa đơn. Tất cả màn AI có “AI gợi ý, bạn kiểm tra lại” và cách sửa/từ chối. Giữ Momo Trust Sans, chữ >=16px, điểm chạm >=44px, safe area, màu và chân trang.

## API/mock/package

Client bearer đủ scan/import/cash/profit/ask-buy/incoming/weekly/members theo contract; contract sinh lại bằng sync-shared, không sửa nguồn. Mock giữ dữ liệu nền cũ, thêm tiền 1.800.000 + 2.400.000, tháng 62.400.000 / 53.000.000 / 3.100.000, lời 6.300.000; câu hỏi 8 triệu → partial, gợi ý 3.000.000; chuyển khoản 330.000 GOC PHO TT và 150.000 CK; ba máy. Ngày hạn/tuần/tháng tính theo lịch Việt Nam, không đóng đinh ngày của canvas. Mock xác nhận/import có source scan/bank và createdByLabel. Mã mẫu 246810/editor, 135790/viewer dành cho sổ trống; invite tạo trong cùng tiến trình mock có kiểm tra dùng một lần/hết hạn.

Package mới (SDK 58, có trong Expo Go):

| Package | Phiên bản |
| --- | --- |
| expo-image-picker | ~58.0.10 |
| expo-image-manipulator | ~58.0.16 |
| expo-notifications | ~58.1.10 |

Đã thêm cấu hình quyền ảnh/máy ảnh tiếng Việt qua app config và plugin notifications. Expo Go có lời xin quyền hệ thống của chính Expo Go; UI vẫn giải thích bằng tiếng Việt. Cấu hình quyền tên Modebt đầy đủ áp dụng khi build app riêng.

## Kiểm tra cuối

| Lệnh/kiểm tra | Kết quả |
| --- | --- |
| Mobile `npm test` | 9 file, 35 test đạt |
| Mobile `npx tsc --noEmit` / `npm run lint` | Đạt, không lỗi/cảnh báo |
| Mobile `npm run check:shared` | Đạt |
| Mobile `npm run e2e` | 12/12 đạt, lần cuối 1,3 phút |
| `npx expo export -p web` | Đạt; E2E chạy chính bản export trên 8084 |
| `npx expo export -p ios --output-dir .expo/r3-ios` | Đạt, bundle Hermes iOS |
| `npx expo-doctor` | 20/20 đạt |
| Root `npm test` | 31 file, 111 test đạt |
| Root `npx tsc --noEmit` / `npm run lint` | Đạt, không lỗi/cảnh báo |
| `git diff --check` | Đạt |
| Ảnh | 14 PNG đúng 390×844 |

Unit mới kiểm tra endpoint/bearer/multipart, seed, cash/profit/ask-buy, import toàn bộ hoặc không ghi, role/source, confirm một lần/hoàn tác, lời mời hết hạn/dùng một lần, viewer từ chối ghi, thời điểm nhắc 08:00 Việt Nam qua năm mới và duyệt dòng mờ/ngày/0đ. E2E giữ 7 ca hồi quy và thêm 5 ca vòng 3: các màn/ảnh, chọn ảnh qua file picker web và nén JPEG thật → kiểm tra dòng mờ → import/hóa đơn, tiền về/hoàn tác/bỏ CK/giả lập, mã mời/viewer, đếm tiền/lưu tháng/hỏi giọng nói/từ chối không tạo entry. Kiểm tra console/pageerror, không tràn ngang và vùng chạm khi chụp.

Không sửa các vùng cấm: `git diff d441337 --name-only -- lib/contracts.ts lib/core lib/server app supabase components` rỗng. Ngoài mobile/docs/ảnh, chỉ bỏ một biến `amt` không được dùng trong `scripts/qa/mobile-check.mjs` để lint toàn repo sạch, không thay hành vi helper. Không thay `.env.local`, deploy hoặc apply migration; toàn bộ thử app vòng này dùng mock, không gọi backend/OpenAI/Supabase thật. Cảnh báo Vite CommonJS cũ của runner unit root không làm thất bại test.

## Ảnh

Bộ ảnh vòng trước giữ nguyên. Bộ mới tại `docs/screens/iphone-r3-*.png`:

- [Hôm nay](screens/iphone-r3-overview.png) · [Entry](screens/iphone-r3-entry.png)
- [Chụp sổ](screens/iphone-r3-scan-book.png) · [Duyệt sổ](screens/iphone-r3-scan-book-review.png) · [Hóa đơn](screens/iphone-r3-scan-invoice.png)
- [Ngăn kéo](screens/iphone-r3-drawer.png) · [Hỏi nhập hàng](screens/iphone-r3-ask-buy.png) · [Trả sau](screens/iphone-r3-paylater.png) · [Lời lỗ](screens/iphone-r3-profit.png)
- [Tiền về](screens/iphone-r3-auto-match.png) · [Lịch trả](screens/iphone-r3-due-alert.png) · [Tuần](screens/iphone-r3-weekly.png)
- [Dùng chung](screens/iphone-r3-family.png) · [Vào sổ](screens/iphone-r3-join.png)

## Điểm cần lead thống nhất / tích hợp

1. **Lời tạm tính ngăn kéo:** mẫu thiết kế yêu cầu 500.000đ và vốn 1.050.000đ. Công thức comment trong CashDrawer (`min(profit tháng, total - reserve)`) với 6.300.000 và 4.200.000 − 2.650.000 cho ra **1.550.000đ**, vốn 0. Mock seed giữ đúng mẫu 500.000/1.050.000, có cap theo tiền còn lại/lợi nhuận; UI thật hiển thị nguyên kết quả backend, không tự sửa. Đề xuất lead chốt công thức phân bổ lợi nhuận ngăn kéo và đồng bộ comment/Track A trước tích hợp. Chưa đổi contract.
2. **Sổ 6 dòng có khoản 0đ:** ImportLine yêu cầu PositiveVnd nên không thể nhập nguyên 6 dòng của artboard. UI bỏ chọn dòng 0đ mặc định, báo rõ và nhập 5 khoản 730.000đ; có thể sửa số tiền rồi chọn lại. Không tạo giao dịch 0đ hoặc đổi schema.
3. Mẫu mock chỉ phục vụ UI và kiểm tra trong một tiến trình; invite/membership không đồng bộ ledger giữa hai iPhone khi mock. Dùng API/RLS/RPC của Track A cho chuyển máy thật. Trước tích hợp phải thử bearer, scan vision, import atomic, quyền và join bằng mã với backend/migration mới.
4. Chưa có kết quả camera, quyền hệ thống hay giao thông báo trên iPhone thật. Đã kiểm tra picker/nén ở web, plan thời gian bằng unit, API giả và bundle iOS; cần lead thử thiết bị Expo Go. Không coi export iOS là thử thiết bị.

Chạy: `cd ~/so-no-b/mobile && EXPO_PUBLIC_MOCK=1 npx expo start --go --clear --port 8081`. Hướng dẫn thêm trong [mobile/README.md](../mobile/README.md). Sau Track A sẵn sàng, đổi sang `EXPO_PUBLIC_MOCK=0` với API URL có thể truy cập từ iPhone.

## Commit Vòng 3

- `c6e978d` — API bearer, mock SME và contract sinh chung, package/config.
- `f58b221` — chụp/nén/duyệt/import sổ và hóa đơn.
- `27bdf04` — ngăn kéo, lời lỗ và hỏi nhập hàng bằng giọng nói/trả sau.
- `db5cd41` — tiền về, tuần và thông báo hạn trả cho chủ tiệm.
- `dbef57b` — sổ dùng chung, mã mời, viewer và điều hướng.
- `856c650` — input tiền, invoice gọn hơn, thông tin shop chỉ owner sửa, dọn biến QA không dùng.
- `f7426e9` — E2E vòng 3 và 14 ảnh 390×844.
- Commit tài liệu kế tiếp — README và báo cáo Vòng 3 (phần này).

---

# Vòng 4 — Hỏi AI trên iPhone, 29/11/2026

Phạm vi theo Track B của `2026-11-29-modebt-ai-chat.md`; worktree đã ở main `87d05d8` khi bắt đầu. Chỉ thay mobile và docs. Không đổi contract nguồn/backend, không thêm package, không deploy/migration. Dòng chân trang dự thi đã được main bỏ; không đưa lại.

## Thực hiện

- `/ask` và lối vào Hôm nay/Ngăn kéo đổi thành **Hỏi AI**. Màn trống có lời chào và đúng bốn câu hỏi gợi ý. Bong bóng user bên phải nền thương hiệu, assistant bên trái trắng; câu trả lời là Text thuần, không renderer markdown. Có link, tối đa ba câu hỏi tiếp, nhãn “AI trả lời từ số liệu trong sổ, bạn kiểm tra lại”, trạng thái đang trả lời, lỗi/Thử lại và Cuộc hỏi mới.
- Ô nhập/nút nói/nút gửi cố định ở dưới danh sách cuộn, trên tab. Dùng KeyboardAvoidingView có sẵn của shell, không lồng hai lớp tránh bàn phím. Input trống một dòng, lớn dần tới giới hạn; danh sách tự cuộn xuống tin mới, tôn trọng reduced-motion. Giữ font Momo Trust Sans, chữ 16px trở lên, vùng chạm >=44px.
- Hội thoại và bản nháp trong state ở provider, giữ khi đổi tab; không lưu AsyncStorage. Clear/đổi shop hoặc user hủy request đang chờ và bỏ response muộn. Chỉ gửi 20 tin gần nhất, mỗi content tối đa 1000 ký tự, tin cuối là user. Chặn gửi đồng thời; retry giữ đúng bubble cũ, không nhân đôi câu hỏi. Transport chat có bearer và tín hiệu hủy, giữ timeout/lỗi của client hiện có.
- Câu nhập hàng có AskBuyResponse ngay trong bubble: headline, ba lý do, số gợi ý, biểu đồ 14 ngày và thẻ mở trả sau. Chọn thẻ nào dùng đúng kết quả của thẻ đó cho màn Paylater, kể cả nhiều lượt hỏi. Cuộc hỏi mới xóa lựa chọn cũ.
- Link map `/customers/<uuid>` → party customer, `/suppliers/<uuid>` → party supplier, `/cashflow` → drawer, `/reports` → reports, `/import` → scan-book; cũng hỗ trợ list customers/suppliers. Chỉ mở đường dẫn nội bộ đã biết, bỏ link ngoài/không hợp lệ. Viewer ẩn link import.
- Nói tái dùng ghi âm/transcribe: transcript trở thành câu hỏi chat, mở ngay hội thoại đang trả lời thay vì gọi ask-buy riêng. Hủy/lỗi micrô có lối quay lại gõ câu hỏi; không xóa draft ghi sổ khi nói hỏi AI. Viewer cũng được nói hỏi vì đây là tác vụ đọc, không mở quyền các route ghi khác. Không tạo entry khi hỏi.
- Mock `chat` dùng reports/cash/profit/danh sách hiện tại: bốn câu gợi ý, link ID thật, số mẫu 330.000/1.450.000/6.300.000 và câu 8 triệu kèm đề xuất 3.000.000. Sau thay đổi sổ câu trả lời đổi theo; thiếu số liệu nói rõ và chỉ chỗ nhập; câu khác fallback về chuyện cửa hàng. `usedAi=false`, không gọi OpenAI.
- Sinh lại shared contract bằng script. Mock web trên main có thêm re-export round3 tới module riêng của web; script bỏ đúng bridge đó vì mobile đã có adapter native round3. Không sửa file sinh bằng tay, không copy các request cookie của web vào mobile.

## Kiểm tra

| Kiểm tra | Kết quả |
| --- | --- |
| Mobile `npm test` | 11 file, 54 test đạt |
| Mobile `npx tsc --noEmit` / `npm run lint` | Đạt, không lỗi/cảnh báo |
| Mobile `npm run check:shared` | Đạt |
| Mobile `npm run e2e` | 15/15 đạt trên web export mock |
| `npx expo export -p web` | Đạt qua webServer của E2E, port 8084 |
| `npx expo export -p ios --output-dir .expo/r4-ios` | Đạt, Hermes bundle |
| Root `npm test` | 33 file, 118 test đạt |
| Root `npx tsc --noEmit` / `npm run lint` | Đạt, không lỗi/cảnh báo |
| `git diff --check` | Đạt |

Unit mới kiểm tra body/bearer/abort của chat, lịch sử tối đa 20, nội dung tối đa 1000, gửi đồng thời, retry không lặp, clear/response muộn, scope shop/user, link nội bộ/ngoài/viewer, bốn câu mock, dữ liệu thay đổi/thiếu và câu ngoài phạm vi. E2E mới kiểm tra bốn prompt, trả lời/hỏi tiếp, link sang khách/NCC/ngăn kéo/import, chuyển tab giữ hội thoại, clear, AskBuy/Paylater, ô nhập trên tab khi viewport thu còn 390×600, giọng nói cho viewer và không tạo giao dịch. Các ca vòng 3 đã chuyển sang tên Hỏi AI, bấm câu gợi ý thay vì tự gọi ask-buy lúc mở màn. Mỗi ca kiểm tra console/pageerror và tràn ngang; ảnh kiểm tra vùng chạm.

Chưa thử chat backend/OpenAI thật hoặc bàn phím/micrô iPhone thật trong vòng này. Backend do Track A tích hợp; kiểm tra bằng mock và bundle native không thay thế thử thiết bị. Cảnh báo CommonJS/ESM của runner Vitest root là cảnh báo scaffold cũ, không làm test thất bại.

## Ảnh 390×844

Bộ ảnh trước giữ nguyên. Bộ mới từ Expo web export:

- [Màn trống và bốn gợi ý](screens/iphone-r4-ask-empty.png)
- [Hội thoại trả lời và link](screens/iphone-r4-ask-reply.png)
- [Thẻ kết luận nhập hàng trong bubble](screens/iphone-r4-ask-buy.png)
- [Dòng tiền trong bubble](screens/iphone-r4-ask-cashflow.png)

## Commit

- `c8a68e7` — client/mock chat, state trong phiên, lịch sử/hủy/retry, map link và unit test; đồng bộ shared.
- `8cd5ded` — màn hội thoại, composer, giọng nói, thẻ nhập hàng và đổi lối vào Hỏi AI.
- `be295a2` — E2E hội thoại, cập nhật hồi quy vòng 3 và bốn ảnh.
- Commit tài liệu kế tiếp — README và báo cáo Vòng 4 (phần này).

## Vòng 5 — Gợi ý sản phẩm MoMo trên iPhone (30/11/2026)

- Đồng bộ `FinanceOffer`/`ChatResponse.offers` bằng `sync:shared`, thêm bearer `GET /api/offers`. Không sửa backend hay contract gốc; không thêm dependency.
- Thẻ hồng nhạt `FinanceOfferCard`: nhãn “Gợi ý từ MoMo”, tên, headline, reasons, số tiền, nguyên văn note từ API. “Tìm hiểu thêm” mở hộp thông tin trong app; trang `/paylater` dùng offer đã chọn, không còn các ô điều kiện đang cập nhật. Không mở link ngoài, không dùng logo MoMo.
- Hiện offer trong câu trả lời Hỏi AI và mục Gợi ý tài chính trên Ngăn kéo ảo/Lời lỗ. Sau cập nhật tiền hoặc lời lỗ, gọi lại offers. “Để sau” ẩn sản phẩm trong phiên, giữ qua đổi màn; đổi sổ/người dùng thì tạo phiên mới.
- Mock nhớ số tiền nhập hàng gần nhất từ tin người dùng có ngữ cảnh nhập/lấy/đặt hàng. Hỏi nhập 8 triệu rồi “Nếu tôi vẫn muốn nhập hàng thì sao” đều có Ví Trả Sau 5 triệu (8 triệu trừ khoản nhập trước gợi ý 3 triệu). Không lấy số tiền từ câu trả lời AI hay câu hỏi thu tiền của khách.
- Điều kiện mock: paylater cần thiếu tiền sau phần giữ trả nhà cung cấp trong 7 ngày, tháng có lời và phần thiếu không quá hai lần lời tháng; GET không có câu hỏi chỉ gợi ý paylater khi tiền đang có nhỏ hơn khoản cần trả trong 7 ngày. Savings trừ `reserveForSuppliers` và 20% vốn, còn ít nhất 1 triệu mới hiện, làm tròn xuống 100.000đ. Không cộng tiền khách hẹn vào tiền thực có.
- Lưu ý số mẫu: mock hiện có tổng tiền 4.200.000đ, giữ **2.650.000đ** cho tất cả nhà cung cấp (trong đó 1.450.000đ đến hạn trong 7 ngày). Công thức savings trong contract cho 710.000đ, nên chưa đủ điều kiện. E2E tăng tổng tiền thực có lên 6.000.000đ, gợi ý đúng 2.100.000đ; không đổi số liệu sổ để ép hiện sản phẩm.
- Unit: **77/77**, 15 file; e2e mock đầy đủ **18/18**; `tsc --noEmit`, `eslint .`, `check:shared` sạch. Kiểm tra backend thật và bản Release iPhone chưa thực hiện trong vòng này; chạy mock khi Track A làm API song song. Không deploy.

Ảnh mock 390×844 (riêng wide 1440×900):
[Hỏi nhập hàng](screens/iphone-r5-paylater-chat.png),
[hỏi tiếp](screens/iphone-r5-followup.png),
[hộp thông tin](screens/iphone-r5-offer-dialog.png),
[trang sản phẩm](screens/iphone-r5-product.png),
[savings ở ngăn kéo](screens/iphone-r5-savings-drawer.png),
[savings ở lời lỗ](screens/iphone-r5-savings-profit.png),
[savings trong chat](screens/iphone-r5-savings-chat.png),
[1440px](screens/iphone-r5-wide.png).

## Vòng 6 — Dashboard và lịch thu/trả (01/12/2026)

- Commits: `99541e7` (contract/API/mock), `b10ea32` (dashboard/lịch), `1eac0a8` (due-alerts); commit QA kèm ảnh tiếp theo.
- 4 ô số 2×2, quá hạn màu đỏ; Cần thu/Cần trả có 5 dòng, ngày gần nhất, hồ sơ và thao tác nhanh. Lịch tháng bắt đầu T2, chấm xanh/cam/đỏ, vòng tròn hôm nay, lọc, đổi tháng bằng nút hoặc vuốt ngang; sheet ngày có tổng và thao tác. Lịch trình có khối quá hạn trước; due-alerts dùng cùng API calendar, giữ thông báo cục bộ hiện có. Công cụ cửa hàng/tiền về/tuổi khoản nằm dưới lịch.
- API mobile: `getCalendar(from,to)` dùng bearer, nhận đúng CalendarResponse. Mock lấy lời hẹn/số dư và payableSchedule hiện tại, không viết lại FIFO; trả thêm 3 số Reports. Mẫu có hôm nay, quá hạn, tuần tới và tháng sau. Số tiền không do AI tính.
- Khi root contract Track A chưa có round 6, `sync-shared.mjs` lấy đúng block contract từ brief và thêm Reports fields; compatibility ở generated mock chỉ bỏ 3 field chưa tồn tại, mobile wrapper tính đủ. Sau merge Track A cần chạy lại sync/check shared theo source mới. Không sửa root contract/backend.
- Unit 82/82; tsc/lint sạch; full e2e mock 19/19. Ảnh 390×844, thêm wide 1440×900; cổng 8084, không dùng 3102. Chưa chạy trên iPhone thật/backend thật. Không thêm package, không deploy/migration.
- Ảnh: `docs/screens/iphone-r6-{dashboard,month,day,agenda,due-alerts,wide}.png`.

## Vòng 7 — Việc nên làm hôm nay (01/12/2026)

- `70fdd91`: contract Round 7, bearer `getTodos(refresh?)`, `createPromise`, mock tối đa 8 ứng viên theo brief. `a18480a`: thẻ todo đầu Tổng quan, tối đa 5 việc, icon/summary/reason/impact, nhãn AI khi usedAi, hành động chính, Xong/Để sau/Hoàn tác và tiến độ.
- AsyncStorage theo `modebt:todos:<shop>:<ngày VN>`, không gọi API để đánh dấu xong. Có hàng đợi ghi chống mất thao tác nhanh, lỗi đọc/ghi có thử lại, đổi ngày/sổ không lẫn tiến độ. Nút mở nhận/trả tiền chỉ điền phiếu để người dùng kiểm tra, không tự ghi sổ. Action promise mở form Hẹn thanh toán, kiểm tra số dư/ngày và chỉ POST khi xác nhận; viewer không ghi được.
- Mock thuần tạm ở `mobile/lib/todos-mock.ts`, có test mọi luật tối thiểu. Lead cần đối chiếu với Track A khi merge: quá hẹn gộp theo khách, tối đa 3 khách lớn nhất, tiền gộp chặn theo số dư; stale cash tính theo ngày VN, high thiếu tiền ưu tiên hơn low cập nhật. Mọi số tiền tính bằng code, usedAi=false. Link web được ánh xạ theo allowlist sang màn native.
- Sync đã chép cả core calendar của vòng 6 để shared mock chạy sau merge, bỏ seed lịch trùng. Generator sẵn sàng chép core todos nếu file đó có sau merge; chưa thay mock tạm bằng luật Track A chưa có trong branch này.
- Unit 95/95 (18 file), full e2e mock 21/21, tsc/lint/check:shared sạch. Không thêm dependency, không sửa backend, không dùng 3100/3102, không deploy. E2E mock cổng 8084; chưa xác nhận backend thật/iPhone thật ở vòng này.
- Ảnh 390×844: `docs/screens/iphone-r7-{overview,progress,empty,promise}.png`. Commit QA tiếp theo chứa e2e và ảnh.

## Vòng 8 — Modebt AI: variant, client/state/voice (02/12/2026)

- Commit sớm `4cca2f0` (variant + AiShell stub), `1a656b4` (đúng contract useAgent + API/mock/history), `c28d4e9` (useVoiceCommand + lifecycle/test). Bàn giao chi tiết cho lead ở [track-b-ai-handoff.md](track-b-ai-handoff.md).
- `EXPO_PUBLIC_APP_VARIANT=ai`: Modebt AI, bundle `com.duythai201.modebt.ai`, scheme modebtai. App cũ mặc định giữ nguyên. AiShell chỉ stub, không dựng thay UI lead. Không thêm package.
- Confirm/undo/cancel có single-flight, giữ history 20 lượt theo shop/ngày, chặn viewer/expiry/ambiguity/amount/date không hợp lệ; chỉ ghi sau confirm, refresh sổ sau confirm/undo, reminder mở share sheet sau xác nhận. History mount mới chờ các lần ghi còn bay để không mất câu trả lời. Voice tái dùng mic/transcribe + File upload, start/stop theo đúng shape, cleanup và chống kết quả cũ can thiệp bản ghi mới.
- Mock agent là adapter tạm đúng type khi shared core Track A chưa có trong branch; cần thay/đối chiếu khi merge. Có test thật trên mock ledger cho không tự ghi, chọn tên mơ hồ, sửa tiền/ngày, idempotence, undo, TTL/cancel/khác scope và viewer.
- Kiểm tra: unit **118/118** (22 file), tsc/lint/check:shared sạch; classic e2e **21/21**, AI stub smoke **1/1** ở 390 và 1440px. Theo điều phối, chưa có commit UI AI và đã chọn bàn giao hook + smoke trước; e2e UI AI toàn luồng sẽ chạy sau khi lead thay stub. Chưa thử backend thật/native microphone ở vòng này.
- Chỉ dùng cổng 8084/8085/8086; không dùng 3100/3102, không deploy/apply migration. Không giữ screenshot cũ do classic regression tạo lại.
