# Báo cáo Track A — Sổ Nợ

Hoàn thành A1–A9 trong worktree `/Users/phamduythai/so-no-a`, branch `track-a`.

## Các commit

| Task | Commit | Kết quả |
| --- | --- | --- |
| A1 | `3f9a19f` | Chuẩn hóa tiếng Việt, tìm khách, đọc số tiền |
| A2 | `4323568` | Số dư, FIFO, tuổi nợ và điểm rủi ro |
| A3 | `98fbb29` | VietQR TLV, CRC16 và danh sách ngân hàng |
| A4 | `ff335e3`, `f0c264f` | Schema, RLS và script kiểm tra cách ly tiệm |
| A5 | `9b482dc` | Supabase session/admin, auth, HTTP errors, row mapping, proxy |
| A6 | `3cbac6e` | API CRUD, hẹn trả quá hạn, báo cáo và share link |
| A7 | `de840b6` | Parse/reminder/risk AI với fallback xác định |
| A8 | `22e76da` | Sổ công khai và seed 6 khách |
| Rà soát | `b4e31cf` | Tính chính xác số lượng lẻ × giá nguyên VND; QR tổng số dư lớn |
| Rà soát | `9afdc4b` | Test public response, view đối chiếu số dư, định dạng code |
| A9 | Commit chứa báo cáo này | Kiểm tra cuối và bàn giao |

## Kiểm thử

- Mỗi task có logic mới A1–A3, A5–A8 đều bắt đầu với test thiếu module thất bại, rồi implement và test pass. A4 có static migration test fail trước khi viết SQL. Hai lỗi biên được tái hiện bằng test fail trước khi sửa.
- `npm test`: **12 test files, 56 tests PASS**.
- `npx next typegen`: PASS. Scaffold dùng `LayoutProps` do Next sinh ra, nên cần bước này trước lần chạy TypeScript đầu tiên trên checkout mới.
- `npx tsc --noEmit`: PASS, không có lỗi.
- `npm run lint`: PASS.
- HTTP smoke test trên Next dev port **3102**, tắt khi hoàn tất. `/api/shop`, `/api/customers`, `/api/reports`, token công khai đúng định dạng và `/api/ai/parse-entry` trả 503 JSON khi biến môi trường Supabase trống. Token sai định dạng trả 404, các response statement có `Cache-Control: no-store` và `X-Robots-Tag: noindex`.
- Fake AI kiểm tra output sai schema/sai tiền, che SĐT khỏi input, tính tổng món và fallback. Không gọi OpenAI thật.
- Vitest in cảnh báo cấu hình CommonJS/ESM của file `vitest.config.ts` có sẵn. Cảnh báo không làm test fail; file cấu hình chung được giữ nguyên.

## Quyết định triển khai

- Thêm composite FK `(customer_id, shop_id)` để chặn tham chiếu chéo tiệm ngay ở DB.
- Hủy + ghi lại dùng RPC `void_entry`: khóa dòng, cập nhật void và insert replacement trong cùng transaction. Lỗi insert sẽ rollback phần void. Unique partial index bảo đảm một active share link cho mỗi khách kể cả khi tạo đồng thời.
- Phân trang đọc dữ liệu server để vượt giới hạn mặc định 1.000 dòng của PostgREST. Số dư vẫn được tính bằng code từ các dòng chưa hủy.
- Hẹn trả quá hạn được suy ra theo ngày tại `Asia/Ho_Chi_Minh`, không cập nhật DB trên GET.
- Xử lý xung đột giữa trigger cấm hard-delete và yêu cầu reset seed bằng RPC `reset_seed_shop`: chỉ service role được gọi, kiểm tra đúng tên `Tạp hóa Cô Ba`, khóa tiệm, và mở ngoại lệ xóa trong transaction đó. Seed từ chối ghi đè tiệm tên khác. RPC này chưa được chạy.
- View `customer_balances` dùng `security_invoker = true` để đối chiếu với số dư code mà vẫn theo RLS của caller.
- AI chỉ nhận trường cần thiết, che số điện thoại trong văn bản, đặt `store: false`, không log prompt/response. Thiếu key hoặc model dùng fallback. Số tiền do code kiểm tra; phép nhân số lượng lẻ dùng BigInt theo biểu diễn thập phân, không tính tiền bằng float.
- Sổ công khai chỉ chiếu DTO trong contract, lọc theo đúng khách/tiệm và bỏ dòng void. Không trả customer phone, private note của khách, risk hay ID nội bộ.

## Biến môi trường cần cho tích hợp

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: session chủ tiệm.
- `SUPABASE_SERVICE_ROLE_KEY`: chỉ trên server, dùng cho sổ công khai và seed.
- `NEXT_PUBLIC_APP_URL`: URL gốc chính xác để tạo link `/s/<token>`.
- `OPENAI_API_KEY` và `OPENAI_MODEL`: tùy chọn, phải có cả hai mới dùng AI.
- `NEXT_PUBLIC_MOCK=1`: dành cho bản UI thử nghiệm, proxy bỏ redirect; API thật vẫn kiểm tra session và không tự chuyển sang mock.

## Bàn giao và phần chưa kiểm chứng

- Lead cần tạo Supabase project, apply migration và chạy `supabase/tests/rls.sql` trong project thử nghiệm. Static SQL tests chỉ kiểm tra cấu trúc, chưa xác nhận thực thi Postgres/RLS/RPC.
- Chưa chạy seed, OTP, API DB thật, cạnh tranh transaction trên Postgres hoặc OpenAI thật do chưa có project/key. Seed có thể chạy lại sau lỗi nhưng không thiết kế cho hai tiến trình seed chạy đồng thời.
- Sau khi cấu hình, chạy seed bằng `npx tsx --env-file=.env.local scripts/seed.ts <owner-email>`. Script reset dữ liệu của đúng tiệm mẫu theo plan, nên chỉ chạy với tài khoản demo.
- Track B và flow UI/E2E nằm ngoài phần bàn giao này. Không sửa file Track B, `lib/core/format.ts` hoặc `lib/contracts.ts`.

## Contract

Không đề xuất thay đổi `lib/contracts.ts`. Phần giải thích risk bằng AI nằm ở `GET /api/customers/:id?explain=1` theo Track A7. Endpoint riêng `GET /api/ai/risk` có trong design nhưng chưa nằm trong danh sách endpoint contract/plan; nếu lead muốn mở endpoint này thì cần phê duyệt bổ sung contract trước.

## Bổ sung 2026-11-28 — dùng sổ ẩn danh và tạo dữ liệu mẫu

Theo `docs/briefs/2026-11-28-no-login-momo-ui.md`, hoàn thành phần Track A.

### Commit

- `f993a7f` — bỏ redirect đăng nhập khỏi proxy, giữ refresh session; API tiếp tục tự xác thực.
- `fbcbe2e` — tách `demoCustomers(now)` và `DEMO_SHOP` vào `lib/server/demo-data.ts`, script seed dùng lại dữ liệu này.
- `e429b6c` — thêm `POST /api/demo/seed` theo `DemoSeedResponse` đã có trong contract, fake test cho 401/409/success và giữ cấu hình tiệm riêng.
- Commit `test: verify anonymous demo seeding and tenant isolation` — kiểm tra cookie refresh và script tích hợp opt-in `scripts/test-demo-anonymous.mjs`.

### Hành vi

- Proxy cho trang đi tiếp khi thiếu session/cấu hình, đồng thời duy trì cơ chế cập nhật cookie Supabase. `/login`, `/auth/callback` và sổ công khai vẫn hoạt động theo đường dẫn cũ.
- Hàm dữ liệu mẫu thuần sinh mới 6 khách với các mốc thời gian tương đối. Test kiểm tra tại hai ngày khác nhau, các mức rủi ro Lan vừa, Tuấn cao, Hoa thấp, Minh hết nợ, Bảy cao, Năm thấp và không chia sẻ mutable fixture giữa các lần gọi.
- Endpoint seed dùng `requireShop` và client session của người gọi. Kiểm tra mọi khách trong tiệm, kể cả khách archived. Có khách thì trả đúng 409 `{error:"Sổ đã có khách"}` trước khi ghi.
- Khách được insert một batch với UUIDv8 ổn định theo shop/index. Hai yêu cầu seed đua nhau vào cùng tiệm sẽ va chạm khóa chính ở batch khách; lỗi unique được đổi thành 409 trước khi ghi thêm entries/promises cho yêu cầu thua.
- Tên tiệm mặc định chuyển thành `Tạp hóa Cô Ba`; tên riêng được giữ. Chỉ thêm toàn bộ ngân hàng mẫu khi cả ba trường ngân hàng trống, tránh ghép mã MB hoặc tên chủ tài khoản mẫu với số tài khoản riêng đã nhập.
- Route không dùng admin client, không gọi RPC reset của script seed, không xóa dữ liệu.

### Kết quả kiểm tra

- `npm test`: **16 test files, 69 tests PASS**.
- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS.
- Vitest vẫn có cảnh báo CommonJS/ESM từ cấu hình chung có sẵn, không ảnh hưởng kết quả.
- Supabase thật + Next dev port **3102**, dùng public key để `signInAnonymously`, đưa cookie SSR vào HTTP request:
  - `/` và `/reports`: HTTP 200 khi chưa đăng nhập, không redirect.
  - `/api/shop` và `POST /api/demo/seed`: 401 khi không có session.
  - User ẩn danh mới seed thành công `{created:6}`. GET danh sách xác nhận đủ 6 khách, số dư Minh = 0 và toàn bộ risk đúng dự kiến. Tên tiệm và MB/0123456789 được thiết lập.
  - Gọi seed lần hai trả 409; danh sách trước/sau hoàn toàn giống nhau.
  - User ẩn danh thứ hai thấy danh sách trống; truy vấn Supabase trực tiếp vào shop thứ nhất cũng trả `[]`, xác nhận RLS trên lần thử này.
- Chạy lại integration bằng `SO_NO_RUN_LIVE_DEMO=1 node --env-file=.env.local scripts/test-demo-anonymous.mjs` khi dev server ở 3102. Mỗi lần chạy tạo hai user mới và giữ dữ liệu, cần chủ động opt-in.

### Dữ liệu thử nghiệm được giữ lại

- User có tiệm mẫu: `0443e14c-c4c3-4317-a00c-1c500ab2aaa5`.
- User thử cách ly: `64ebbabd-c0a4-453f-bce9-2a02101964f5`.
- Shop mẫu: `6d007a4a-d479-4b48-8f25-58dd62622e1b`.
- Không apply migration, không chạy script reset seed, không xóa dữ liệu. Dev server tạm được tắt sau kiểm tra.

### Giới hạn cần biết

Các batch ghi customers, entries, promises và cập nhật shop là các request PostgREST riêng. Nếu một batch sau thất bại, các batch trước đó có thể đã được ghi; API trả lỗi và lần seed tiếp theo sẽ 409 vì đã có khách. Không tự rollback bằng xóa theo ràng buộc của brief. Muốn toàn bộ seed atomic trên nhiều bảng cần một RPC transaction mới được lead duyệt và apply trong đợt sau. Test/live check lần này xác nhận luồng thành công và từ chối lặp, chưa giả lập lỗi mạng giữa các batch trên Supabase thật.

Contract không cần thay đổi. Không sửa migration, file Track B, `.env.local` hoặc `lib/contracts.ts`.

## Modebt SME backend — 29/11/2026

Đã thực hiện phần Track A trong worktree so-no-a, branch track-a. Các mục logic có test fail trước khi triển khai và pass sau khi sửa.

### Thay đổi

- Migration 20261129000003_payables.sql thêm role, purchase/payout, due_date, cập nhật customer_balances và reset_seed_shop cho tên tiệm mới và cũ. void_entry giữ dueDate khi ghi thay thế. Trigger kiểm tra loại giao dịch theo role và giữ role cố định để sổ cũ không bị đổi nghĩa.
- Balance cộng credit/purchase và trừ payment/payout. dueSchedule trừ payout vào ngày hạn sớm nhất, rồi theo ngày giao dịch. Các lô cùng hạn gộp lại. Purchase thiếu hạn dùng ngày ghi theo giờ Việt Nam, xem như đến hạn ngay ngày đó.
- API map role/dueDate, kiểm tra role/kind và ngày thực, lọc role, sort due, nextDue. Reports tách số phải thu và phải trả, chia kỳ phải trả và cộng phần đến hạn trong 7 ngày, bao gồm phần đã quá hạn. Supplier không dùng nhắc khách, lời hẹn, chia sẻ hay bản đối chiếu công khai. Đổi role qua PATCH trả 400.
- Demo dùng Tạp hóa Phú Lộc, 6 khách doanh nghiệp và 4 nhà cung cấp. Tổng phải thu 730.000đ, tuổi khoản phải thu 190.000 / 240.000 / 300.000đ. Tổng phải trả 2.650.000đ, đến hạn trong 7 ngày 1.450.000đ. Ngày tương đối theo now.
- AI và fallback nhận purchase/payout, lọc ứng viên theo role. Fallback nhận hẹn N ngày và trả thêm dueDate theo ngày Việt Nam. Cả seed script và API seed ghi role và due_date.

### Contract cần lead xem xét

ParsedEntry chưa khai báo dueDate dù brief yêu cầu AI parse hạn trả. Đề xuất bổ sung dueDate nullable vào ParsedEntry và schema structured output. Hiện dueDate là trường bổ sung trong kết quả fallback và được giữ khi AI parse thành công. AI chưa tự hiểu được các cách mô tả ngày ngoài mẫu hẹn N ngày. Contract giữ nguyên.

### Kiểm tra

- npm test đạt 93/93 test trong 25 file.
- npm run lint đạt.
- npx tsc --noEmit còn 9 lỗi thuộc Track B, tại components/customer/EntrySheet.tsx, lib/client/mock.ts, lib/client/mock.test.ts và lib/client/collection.test.ts. Các lỗi do thiếu role, dueDate, nextDue sau mở rộng contract. Backend, core, scripts và API không còn lỗi TypeScript trong lần chạy cuối. Đã cài dependencies từ package hiện có để giải quyết lucide-react bị thiếu trong node_modules.
- Supabase thật bằng user ẩn danh trên cổng 3102 trả 200 cho /api/shop, /api/customers?role=supplier&sort=due và /api/reports trên sổ mới trống.
- Probe cột customers.role trả 42703, xác nhận database chưa có migration phải trả. Vì vậy chưa chạy live seed hay ghi purchase/payout. Chưa apply migration.
- User thử được giữ lại với ID 416aab00-fe06-4ff3-832b-bcf1fa9cf77b, shop 160a2eff-f83e-4e09-ba88-e0f6ebcf19dc.
- SQL được kiểm tra cấu trúc bằng test đọc migration. Chưa xác nhận runtime PostgreSQL cho migration và trigger mới.
- Demo seed vẫn dùng nhiều request PostgREST. Nếu lỗi sau batch tạo đối tác, dữ liệu có thể ở trạng thái một phần và lần thử tiếp trả 409. Để atomic hoàn toàn cần RPC riêng được lead duyệt.

### Commit

e424160 thêm migration. 3e9a4ed thêm ledger phải trả. 34e4eb8 thêm API. 2d4b08d thêm demo SME. b7de4fb thêm AI parse. 6ba7988 bổ sung kiểm thử và ràng buộc role. Commit báo cáo cuối cùng chứa phần trình bày mã và tổng hợp kiểm tra.

Cần lead apply migration và kiểm database thật. Track B cần hoàn thiện dữ liệu mock và các trường contract mới để TypeScript toàn repo đạt.

## 2026-11-29 — Backend iPhone Modebt

- Bearer auth được đọc qua Next.js request headers tại Supabase client dùng chung. Mọi route gọi requireShop tiếp tục xác minh getUser và lọc shop theo owner_id. Bearer dùng publishable key và RLS, không đọc/ghi cookie. Không có authorization thì giữ cookie session. Proxy chuyển tiếp request có authorization để route tự xác thực.
- POST /api/ai/transcribe xác thực trước khi đọc multipart audio. Chấp nhận m4a/aac/mp4/webm/wav, kiểm tra MIME, đuôi file, tệp không rỗng, tối đa 4 MiB. OpenAI language vi, OPENAI_TRANSCRIBE_MODEL mặc định gpt-4o-mini-transcribe. Thiếu key trả 503 tiếng Việt, upstream lỗi trả 502. Không ghi âm thanh ra ổ đĩa.
- Parse-entry dùng ParsedEntry contract, schema AI thêm dueDate. Hẹn tương đối được tính theo ngày Việt Nam và chỉ giữ trên purchase. Test ranh giới 18:00 UTC ngày 29/11 → ngày VN 30/11, hẹn 15 ngày → 15/12.
- Rate limit transcribe 30 request/user/giờ, kiểm tra sau auth, trước đọc audio. Giới hạn tính cả request âm thanh lỗi. In-memory từng tiến trình, reset khi restart, không dùng chung giữa nhiều instance. Khi scale cần kho đếm Redis/database dùng chung.
- TDD từng phần: bearer/proxy, transcribe, dueDate và rate limit đều chạy kiểm thử đỏ trước khi code rồi chạy xanh. Bổ sung kiểm thử auth owner/401 và multipart route.
- Kiểm tra cuối: npm test 31 files / 109 tests pass; npx tsc --noEmit pass; npm run lint pass. Đã chạy next typegen và dọn .next/dev/types cũ do validator tham chiếu app/page đã chuyển. Không sửa config TypeScript.
- Smoke test dev cổng 3102 với env thật: bearer sai GET /api/shop và POST /api/ai/transcribe đều 401; Supabase anonymous sign-in và bearer GET /api/shop trả 200. Tạo một anonymous user và shop tương ứng cho smoke test. Không gọi OpenAI thật.
- Chưa kiểm tra trên thiết bị iPhone hoặc audio thật qua OpenAI. Cookie được kiểm thử bằng fake. Giới hạn thời lượng 60 giây trong comment contract chưa được đo ở backend, chỉ kiểm tra 4 MiB theo brief. Multipart chưa có streaming hard cap khi không có Content-Length.
- Không thay contract, mobile, migration hoặc giao diện. Không apply migration hay xóa dữ liệu.

## Vòng 3 — Backend và webapp

### Phạm vi

Các hàm thuần trong lib/core/finance.ts tính ngăn kéo, lời lỗ, dòng tiền 14 ngày, gợi ý nhập hàng và khớp chuyển khoản. Các route cash, profit, ai/ask-buy, ai/scan, import, incoming, weekly và members dùng chung xác thực cookie/Bearer. Ghi nhiều khoản từ ảnh và xác nhận tiền về được thực hiện bằng RPC trong một giao dịch. Scan có giới hạn 4 MiB, 20 lượt/user/giờ và structured output. Ảnh chỉ ở bộ nhớ trong thời gian xử lý.

Webapp thêm /cashflow, /ask, /import, /join, menu và quản lý người dùng chung trong /settings. /so có tiền về, xác nhận, hoàn tác qua voidEntry và tóm tắt tuần. Mock vòng 3 dùng cùng ledger mock hiện có. Các nút mở ghi khoản trong menu và phần hành động của sổ đối tác được ẩn với viewer, API ghi được bảo vệ bằng RLS. Số liệu tháng và tiền đang có sửa bằng form. Bảng nhập ảnh cho phép sửa tên, số tiền và hạn trả trước khi duyệt.

### Migration cần lead apply

supabase/migrations/20261129000004_round3.sql tạo các bảng tài chính, membership, lời mời, bổ sung nguồn scan/bank và mặc định created_by. Backfill owner, trigger đăng ký owner cho sổ mới, RLS theo membership và RPC join_shop có khóa giao dịch, mã dùng một lần, hạn 24 giờ và kiểm tra sổ cá nhân trống. Chỉ owner đọc mã mời. RPC import_lines và confirm_incoming giữ thao tác nguyên tử. reset_seed_shop và demo/seed bổ sung tiền 1.800.000 + 2.400.000, doanh thu 62.400.000, giá vốn 53.000.000, chi phí 3.100.000 cho tháng Việt Nam hiện tại. Tháng trước giữ thiếu dữ liệu.

Đã viết supabase/tests/round3.sql để kiểm tra B chưa join không đọc A, mã hết hạn bị từ chối và viewer chỉ đọc. File kiểm thử chạy trong transaction rồi rollback trên database local dành riêng cho test. Chưa chạy SQL hoặc apply migration lên Supabase. Cần lead xác minh migration, RLS và RPC trên database sau khi apply.

### Env

OPENAI_VISION_MODEL là env tùy chọn mới. Mặc định lấy OPENAI_MODEL, sau đó gpt-4o-mini. OPENAI_API_KEY dùng cấu hình hiện có. Thiếu key thì scan trả 503 tiếng Việt, ask-buy trả kết quả tính bằng luật. Khi có cấu hình AI, ask-buy chỉ nhờ AI viết headline từ kết quả tính, các số tiền và lý do vẫn được tính bằng code.

PLAYWRIGHT_PORT là env tùy chọn của test, dùng 3102 cho worktree Track A, mặc định cũ 3101. Không có env bắt buộc mới cho cơ sở dữ liệu hoặc xác thực.

### Quyết định và giới hạn

- Công thức CashDrawer trong contract lấy min(lời tháng, phần tiền còn lại sau giữ trả nhà cung cấp). Với lời tháng 6.300.000đ, tiền đang có 4.200.000đ và cần trả 2.650.000đ, profitEstimate bằng 1.550.000đ và capital bằng 0. Điều này khác bộ minh họa 500.000đ lời + 1.050.000đ vốn. Code tuân theo contract, đề xuất lead xác nhận lại công thức hoặc dữ liệu minh họa.
- Gợi ý 3 triệu cho khoản nhập 8 triệu dùng phần tiền sau giữ hạn trả cộng một phần bảo thủ của khoản khách chưa thanh toán. Lý do hiển thị rõ điều kiện phải thu được tiền khách trước khi nhập. Đây là ước tính có điều kiện.
- Rate limit nằm trong bộ nhớ từng tiến trình, reset khi tiến trình khởi động lại. Khi triển khai nhiều instance cần bộ đếm dùng chung.
- Chưa gọi OpenAI thật cho ảnh hoặc gợi ý nhập hàng. HEIC có thể bị model upstream từ chối, khi đó trả lỗi 502 có hướng dẫn thử ảnh rõ hơn.
- Request multipart chưa có streaming hard cap cho trường hợp thiếu Content-Length, tệp được kiểm tra sau parse.
- Mock nhập ảnh, thành viên và giả lập tiền về hoạt động trong bộ nhớ của phiên trình duyệt. Vai trò và giao dịch thật cần migration.
- Backend không triển khai OTP theo phạm vi brief. Khôi phục quyền trên máy mới dùng mã mời.

### Kiểm tra

npm test đạt 33 file / 118 test. npx tsc --noEmit đạt. npm run lint đạt, không có lỗi hoặc cảnh báo. Luồng round3 Playwright nhập ảnh, ngăn kéo, hỏi nhập hàng và xác nhận chuyển khoản đạt ở desktop 1440 và mobile 390. Ảnh nằm tại docs/screens/r3-{import,cashflow,ask}-SME-{Desktop,Mobile}.png. Bộ test SQL được giao kèm để lead chạy sau migration.

Kiểm tra bổ sung cuối vòng đạt 10/10 Playwright (luồng cũ và vòng 3 ở cả hai kích thước). Sau chỉnh độ rộng bảng, chạy lại 2/2 luồng vòng 3 đạt. Bảng cuộn ngang trong khung ở 390px để ô sửa tên và tiền giữ đủ rộng.

## Vòng 4 — Hỏi AI

### Backend

POST /api/ai/chat dùng xác thực cookie hoặc Bearer thông qua finance(), giới hạn 30 lượt/giờ/user. ChatRequest được kiểm tra theo contract, tin cuối phải là câu hỏi user. Ngữ cảnh có tên tiệm, ngày Việt Nam, tiền đang có, tổng chưa thu, lịch trả nhà cung cấp, lời lỗ tháng, dòng tiền 14 ngày và số liệu tuần. Danh sách đối tác có ID, tên, vai trò, số dư và lý do ưu tiên. Ngữ cảnh gửi model rút gọn tối đa 30 đối tác và 30 khoản đến hạn.

Câu nhập/lấy hàng/đặt hàng có số tiền gọi lại hàm askBuy thuần và trả askBuy trong response. Model OPENAI_MODEL chỉ viết lời trả lời và chọn linkIds. Server dựng URL từ đối tác thực tế cùng /cashflow, /reports, /import và loại ID ngoài sổ. Structured output kiểm tra bằng Zod, bỏ dấu **, dùng fallback nếu có từ ngữ bị cấm, nội dung quá dài hoặc lỗi upstream. Mọi lời gọi AI có store:false.

Khi thiếu key hoặc model, endpoint trả fallback theo mục Track A. Comment endpoint trong contract đang ghi thiếu key trả 503, đề xuất lead đồng bộ comment khi review. Fallback trả lời các câu gợi ý về khách cần nhắc, lịch trả nhà cung cấp, lời lỗ và câu nhập hàng. Câu khác dùng hướng dẫn quay lại các chủ đề cửa hàng. usedAi biểu thị nguồn câu trả lời. Rate limit lưu trong bộ nhớ từng tiến trình.

### Web và mock

Menu và link Dòng tiền dùng Hỏi AI, route giữ /ask. Trang hội thoại có bốn câu hỏi gợi ý, bong bóng hỏi bên phải và trả lời bên trái, link mở sổ, câu hỏi tiếp, trạng thái chờ, lỗi và Thử lại. Cuộc hỏi mới xóa state và bỏ qua kết quả request cũ còn chạy. Chỉ gửi 20 tin gần nhất. Thẻ nhập hàng tái dùng kết luận, số gợi ý, biểu đồ và thông tin trả sau trong bong bóng AI. Vùng hội thoại tự cuộn đến đầu câu trả lời mới để thấy kết luận. Ô nhập ở dưới vùng cuộn.

Cột Số liệu đang dùng hiện trên desktop, ẩn trên màn nhỏ. Nhãn AI trả lời từ số liệu trong sổ, bạn kiểm tra lại luôn cạnh ô nhập. Hội thoại nằm trong state của trang. Mock dùng chung fallback và số liệu ledger đang mở, vì vậy các khoản nhập hoặc nhận tiền trước đó được phản ánh vào ngữ cảnh.

### Kiểm tra

- npm test đạt 35 file / 126 test.
- npx tsc --noEmit đạt.
- npm run lint đạt, không lỗi hoặc cảnh báo.
- Bộ Playwright đầy đủ đạt 10/10. Sau thêm kiểm tra reset hội thoại và biểu đồ 14 cột, chạy lại luồng vòng 3/Hỏi AI đạt 2/2 ở 1440 và 390.
- Test dùng client AI giả kiểm tra số liệu mẫu, askBuy gợi ý 3 triệu, link ID thực, loại từ bị cấm, fallback khi output sai hoặc upstream lỗi. Route test kiểm tra 401, 400, 429. Mock client test kiểm tra chỉ gửi 20 tin cuối.
- Hai ảnh docs/screens/r4-ask-1440.png và r4-ask-390.png dùng sổ mẫu mới, trước khi nhập thêm ảnh. Kiểm tra chiều rộng không tràn ngang.
- Chưa gọi OpenAI thật hoặc kiểm thử endpoint chat trên Supabase thật trong vòng này. Kiểm tra giao diện và e2e dùng mock.

## Vòng 5 — Gợi ý sản phẩm tài chính MoMo

financeOffers trong lib/core/offers.ts tính sản phẩm từ số liệu thật. Với câu nhập hàng, phần thiếu lấy từ số muốn nhập trừ số askBuy gợi ý để khớp mẫu 8.000.000 − 3.000.000 = 5.000.000đ. Ví Trả Sau yêu cầu tiền sau giữ lịch trả 7 ngày thiếu cho khoản nhập, lời tháng dương và phần thiếu tối đa hai lần lời tháng. Không có câu hỏi, GET /api/offers chỉ gợi ý Ví Trả Sau khi tổng tiền nhỏ hơn số cần trả 7 ngày, với cùng điều kiện lời tháng và giới hạn phần thiếu. Khoản nhập chưa đọc được số tiền không tạo gợi ý.

Túi Thần Tài tính tiền nhàn rỗi bằng tổng tiền trừ reserveForSuppliers và 20% tổng tiền giữ làm vốn. Đủ 1.000.000đ mới tạo offer, số tiền làm tròn xuống 100.000đ. Bộ mẫu 4.200.000đ, reserve 2.650.000đ cho nhàn rỗi 710.000đ nên không hiện savings. Khi tổng tiền là 6.000.000đ, cùng reserve, số tiền gợi ý là 2.100.000đ. Đây là kết quả theo công thức contract.

Chat nhớ khoản nhập có số tiền trong tin người dùng trước đó khi câu hỏi tiếp còn nói về nhập hàng. Đã kiểm thử “Nếu tôi vẫn muốn nhập hàng thì sao” với fallback và client AI giả. Chat nhập hàng trả offers paylater khi đủ điều kiện, câu tiền dư/ngăn kéo trả savings khi đủ điều kiện. Model nhận offers tính sẵn và được nhắc tên sản phẩm như lựa chọn để chủ tiệm cân nhắc. Lời model có lãi suất, phần trăm hoặc hạn mức không có nguồn được thay bằng fallback. Nội dung thẻ và note do code dựng.

GET /api/offers dùng finance() với xác thực cookie/Bearer. Web có FinanceOfferCard trong câu trả lời trước thẻ nhập hàng và mục Gợi ý tài chính trong /cashflow. Mỗi thẻ hiện note, hộp thoại Tìm hiểu thêm và Để sau. Lựa chọn Để sau lưu theo sản phẩm trong sessionStorage, áp dụng đồng thời các thẻ cùng sản phẩm trong phiên. Mock dùng cùng financeOffers và fallbackChat. Thẻ details trả sau cũ đã được gỡ khỏi AskBuyCard.

Kiểm tra cuối đạt 37 file / 138 test, npx tsc --noEmit và npm run lint sạch. Playwright đạt 12/12 ở 1440 và 390 px, gồm nhập 8 triệu thấy Ví Trả Sau, hỏi tiếp giữ gợi ý, xem điều kiện, ẩn trong phiên, cập nhật tiền đang có và thấy Túi Thần Tài. Ảnh trong docs/screens/r5-ask-{1440,390}.png và r5-cashflow-{1440,390}.png. Kiểm tra giao diện dùng mock, OpenAI dùng client giả. Endpoint chưa được thử trên production trong vòng này.

## Vòng 6

Đã triển khai trên track-a sau khi reset về main bdf46e5 theo brief. Thư mục output/ được giữ nguyên.

### Contract, logic và API

Thêm nguyên contract CalendarEventKind, CalendarEvent, CalendarResponse và ba trường collectWithin7Days, overdueCollect, overduePay vào Reports. buildCalendar là hàm thuần, xác thực ngày hợp lệ, thứ tự from/to và khoảng cách tối đa 62 ngày. Lời hẹn open/missed của khách còn số dư được giữ trên lịch, số tiền từng lời hẹn tối đa bằng số dư hiện tại. Lời hẹn kept và khách đã thanh toán đủ được loại ra. Các khoản trả cùng nhà cung cấp và ngày được gộp theo ID ổn định. Quá hạn trước from được trả riêng, mới nhất trước.

GET /api/calendar dùng cùng requireShop hỗ trợ cookie/Bearer, rowsFor giới hạn theo cửa hàng và phản hồi no-store. Calendar và reports dùng chung loadDashboard, tái sử dụng dueSchedule để tính phần phải trả. collectWithin7Days gồm hôm nay và sáu ngày tiếp theo. dueWithin7Days giữ cách tính sẵn có để các màn và API hiện có tiếp tục hoạt động.

Mock dùng dữ liệu ledger hiện tại, gồm hẹn hôm nay, hai lời hẹn quá hạn, hẹn sau năm ngày và sau 32 ngày. Số dư mẫu được giữ, thanh toán xong sẽ loại lời hẹn khỏi lịch.

### Dashboard web

/so có bốn ô số, quá hạn màu đỏ, Cần thu/Cần trả sắp theo ngày gần nhất rồi số tiền. Danh sách đọc lời hẹn đầy đủ của khách để cả lời hẹn ngoài khoảng 62 ngày vẫn có ngày chính xác. Có nút Nhắc, Nhận tiền, Đã trả theo quyền hiện tại và link Xem tất cả. Màn nhỏ chuyển hai danh sách bằng tab.

DueCalendar có lưới tháng 42 ngày bắt đầu T2, tuần và lịch trình, chuyển kỳ, Hôm nay, ba bộ lọc. Chip thu xanh và trả cam, quá hạn có viền và dấu !. Số tiền rút gọn giữ vị trí riêng để tên dài không che mất tiền. Màn 390 dùng chấm màu trong ô ngày, Tháng/Lịch trình và bottom sheet. Desktop mở bảng chi tiết bên phải. Có tổng thu/trả ngày, hồ sơ đối tác, hành động nhanh và ghi lời hẹn qua PromiseSheet hiện có. Phím mũi tên đổi ngày, Enter mở chi tiết. Mọi phép tính ngày mới và ngày tối thiểu của PromiseSheet dùng ngày Việt Nam.

Incoming, Tóm tắt tuần, Aging và đối chiếu được đặt sau lịch. DueLists thay ContactsCard/ScheduleCard trong dashboard.

### Kiểm tra

npm test đạt 40 file / 151 test. npx tsc --noEmit và npm run lint sạch. Bộ E2E web đầy đủ đạt 14/14 ở 1440 và 390 px, gồm kiểm tra lịch, màu chip, bấm ngày, bàn phím, chuyển tháng/tuần/lịch trình, lọc Chỉ trả và lưu lời hẹn. Sau chỉnh chip và ảnh chụp, bộ lịch được kiểm tra lại riêng ở cả hai kích thước.

Ảnh được lưu tại docs/screens/r6-dashboard-1440.png và docs/screens/r6-dashboard-390.png. Các kiểm tra dùng mock/fake. Việc chạy thử Supabase thật thuộc bước tích hợp của lead. Vòng này không có migration hoặc env mới.

## Seed đầy đủ và mở sổ mẫu mới trong dev

Fixture server có 12 khách và 5 nhà cung cấp, số điện thoại Việt và dữ liệu theo ngày hiện tại tại Asia/Ho_Chi_Minh. Có ít nhất bốn lời hẹn thu hôm nay để hiện +N khác, hẹn ngày mai, cuối tháng và nhiều ngày tháng sau, hẹn quá hạn/open/missed/kept, khách đã thanh toán đủ và khách chưa hẹn ngày. Có nhiều hạn trả, một hạn quá hạn đã trả một phần và hai nhà cung cấp cùng ngày. Aging có đủ ba nhóm, rủi ro đủ low/medium/high. Thanh toán, bán chịu và trả nhà cung cấp hôm nay giúp tóm tắt tuần luôn có số liệu kể cả thứ Hai.

Seed ghi các bảng customers, entries, promises, cash_snapshots, monthly_figures, incoming_payments, reminders và share_links bằng client của người gọi và shop_id hiện tại. Tiền đang có 8 triệu, phần cần trả 3,1 triệu, lời tháng này 6,3 triệu, có số liệu tháng trước. Tiền về gồm hai pending để thử đối chiếu tự tin/chọn thủ công, một matched liên kết khoản payment thật và một ignored. Lịch sử nhắc và link xem sổ có sẵn. Túi Thần Tài đủ điều kiện ở Dòng tiền. Hỏi AI “Nhập thêm 8 triệu bánh kẹo được không?” đủ điều kiện gợi ý Ví Trả Sau trong ngữ cảnh nhập hàng.

Settings có Mở sổ mẫu mới khi chạy dev với Supabase thật. Sau confirm, helper signOut scope local, signInAnonymously rồi gọi API seed hiện tại, cuối cùng điều hướng toàn trang về /so để bỏ state của tài khoản cũ. Các lần bấm đồng thời dùng cùng một tác vụ. Khi lỗi, hiển thị thông báo và tải lại /so theo phiên hiện tại. Helper bị chặn trong production. Trình duyệt dùng mock tiếp tục dùng fixture mock riêng. WelcomeScreen của sổ trống giữ luồng seed hiện có. API seed vẫn trả 409 khi sổ đã có khách, kể cả URL có query reset cũ. Luồng mới không có nhánh xóa dữ liệu.

Kiểm tra đạt 158 test ở 41 file, TypeScript và lint sạch. Test fixture có ngày cuối năm, tháng nhuận và 23:30 Việt Nam, lịch, rủi ro, aging, tài chính, điều kiện hai offer, incoming và lịch sử nhắc. Test seed kiểm tra mọi ghi được scope theo shop_id, foreign key matched payment, production 409. Test helper kiểm tra thứ tự signOut/signIn/seed, scope local, chống bấm trùng, chặn production và các nhánh lỗi.

Đã chạy trình duyệt với Supabase và OpenAI thật qua localhost:3102. Seed hai sổ mới thành công, mỗi sổ có 17 đối tác. Xác nhận Hủy giữ sổ cũ, Xác nhận mở sổ khác, và đọc bằng RLS của phiên cũ thấy đủ 17 đối tác sau chuyển sổ. API trả 19 sự kiện trong khoảng 62 ngày, hai pending, lời 6,3 triệu, thu tuần 580.000đ trong ngày kiểm tra. Savings và paylater đều hiện, chat usedAi=true, không lỗi JavaScript.

Bảng shop_members có owner do trigger hiện có tạo. Editor/viewer và dùng chung cần người thứ hai tham gia bằng mã mời thực tế. Ghi âm và đọc ảnh cần người dùng cung cấp âm thanh/ảnh, kết quả duyệt nằm ở state giao diện nên không có bảng để seed sẵn. Các màn này có đối tác và lịch sử mẫu để tiếp tục thử. Không có migration hoặc env mới. Server 3100 của lead được giữ nguyên, lead cần merge các commit để phiên bản đó dùng fixture mới.

## Seed mở rộng 52 đối tác trên localhost

Fixture hiện có 40 khách và 12 nhà cung cấp với tên, số điện thoại Việt đa dạng. Mỗi đối tác có 3–10 khoản ghi, tổng 330 khoản, trải 90 ngày tính cả hôm nay. Phiếu bán/nhập có chi tiết mặt hàng, số lượng và đơn giá cộng đúng tổng tiền. Có nguồn manual, voice, scan và bank. Cùng một giá trị now tạo cùng dữ liệu fixture.

Có 148 lời hẹn open/kept/missed trong khoảng ngày Việt Nam hôm nay −20 đến +45, nhiều lời hẹn hôm nay/tuần này và cụm ngày có ít nhất bốn sự kiện. Hạn trả có quá hạn, trùng ngày, trả một phần và nhiều mốc trong tháng hiện tại/tháng sau. Có 78 lịch sử nhắc, 14 khoản tiền về pending, một matched và ba ignored, cùng 12 tháng số liệu lời lỗ. Ngăn kéo 6 triệu và tổng cần trả 2,46 triệu tiếp tục đủ điều kiện Túi Thần Tài, đồng thời câu hỏi nhập 8 triệu đủ điều kiện Ví Trả Sau.

API ghi customers và entries theo batch để giữ thứ tự foreign key và chặn seed trùng. Các batch promises, cash_snapshots, monthly_figures, reminders, incoming_payments, share_links và cập nhật thông tin sổ chạy song song sau đó. Promise.allSettled chờ mọi batch hoàn tất trước khi trả lỗi. Mỗi bảng có một batch, toàn bộ payload kiểm thử nhỏ hơn 512 KB. Luồng vẫn tạo sổ ẩn danh mới và giữ nguyên sổ trước đó.

Kiểm tra đạt 160 test ở 41 file, tsc và lint sạch. Test kiểm tra số đối tác, 3–10 khoản/đối tác, ngày trong 90 ngày, giới hạn tên/SĐT/amount/items, tính deterministic, cụm ≥4 sự kiện, tháng nhuận/ranh giới năm, các điều kiện offer và lỗi mạng khi nhiều batch cùng chạy.

Đã dùng trình duyệt bấm Mở sổ mẫu mới trên localhost:3102 với Supabase thật. Một request seed trả 52 đối tác trong 1.779 ms, dưới 10 giây. Đọc lại bằng RLS xác nhận 40 khách, 12 NCC, 330 khoản ghi, 148 lời hẹn, 78 nhắc, 12 tháng lời lỗ và 14 pending. Dashboard có 10 ô lịch hiện +N khác, không lỗi JavaScript. Server 3100 của lead giữ nguyên, không có migration hoặc deploy.

## Vòng 7

- `706aea6` bổ sung luật chọn tối đa tám việc, gộp theo khách, tính ngày đầu thiếu tiền và xếp theo ưu tiên, ngày, số tiền.
- `cd4f930` cung cấp `api.getTodos(refresh?: boolean): Promise<TodoResponse>` cho web thật và mock. Mock dùng cùng luật và đọc lại dữ liệu sau mỗi thao tác.
- `551323b` và `5e0ef25` thêm GET /api/ai/todos với auth cookie/Bearer và AI viết lại bằng JSON schema. Server giữ hành động và số tiền do code tính. Khi thiếu key, sai ID, sai số hoặc lỗi model, API trả nội dung theo luật.
- Cache và giới hạn một lần gọi model mỗi phút mỗi sổ nằm trong bộ nhớ tiến trình. Đổi ngày Việt Nam hoặc thay đổi dữ liệu đầu vào làm mất hiệu lực kết quả cũ. Refresh trong thời gian chờ trả kết quả vừa tính theo luật.
- Chạy tuần tự: npm test đạt 195/195 (44 file), tsc và lint sạch. GET trên localhost:3102 khi chưa đăng nhập trả 401. Kiểm thử AI dùng model giả.

## Vòng 8

- Mock dùng chung bắt đầu ở `1cd331e`. Gọi `mockAgent(request, { now, parties, events, cash, weekly, viewer })`, với `now` dạng ISO và hai trường bắt buộc là `now`, `parties`. Mock và fallback dùng chung bộ đọc câu tiếng Việt, xử lý số tiền, ngày theo giờ Việt Nam và danh sách đối tác cần chọn.
- `413dea4`, `8281879` thêm sáu tool đọc và sáu tool đề xuất. Agent chạy tối đa bốn lượt gọi model. Tool trả dữ liệu sổ để dựng thẻ. Viewer chỉ dùng tool đọc. Agent vẫn hoạt động bằng luật khi thiếu key hoặc model lỗi.
- `010a1eb`, `ec7187a` thêm ba endpoint agent, confirm, cancel. Đề xuất gắn sổ và người tạo, hết hạn sau 15 phút. Confirm dùng schema và bộ dựng dòng ghi chung với các endpoint hiện tại. RPC khóa đề xuất, ghi thay đổi và lưu kết quả trong một transaction để xác nhận lặp trả lại cùng kết quả. Ghi bán chịu kèm ngày hẹn tạo giao dịch và lời hẹn cùng lúc. Hoàn tác qua endpoint void hiện có.
- Migration chờ lead review và apply: `supabase/migrations/20261202000007_agent_actions.sql`. Đã parse 13 câu SQL và hai thân hàm PL/pgSQL. Luồng ghi được kiểm tra bằng mock, chưa chạy trên Supabase thật vì migration chưa apply.
- Chạy tuần tự: npm test đạt 220/220 ở 48 file, tsc và lint sạch. Kiểm tra trực tiếp POST /api/ai/agent trên localhost:3102 khi chưa đăng nhập trả HTTP 401. Agent dùng cấu hình OpenAI hiện có.

### Vòng 8 — tên khách mới và hoàn tác

Câu “Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả” tạo đề xuất credit 50.000đ, tên Anh Tuấn và partyId=null. Từ “trả” ở cuối câu không còn đổi giao dịch thành payment. Chỉ tên khớp đầy đủ sau khi bỏ danh xưng mới tự chọn đối tác. Tên gần giống nằm trong candidates, không khớp thì candidates rỗng. Nếu model chỉ tìm tên, backend vẫn dùng luật để đề xuất ghi sổ. Title có tên, hành động và số tiền.

Confirm createParty=true đã kiểm tra khách mới, giao dịch và lời hẹn được chuyển trong cùng một RPC transaction. Migration bổ sung 20261202000008_agent_undo_new_party.sql chưa apply. Hoàn tác hủy giao dịch, xóa lời hẹn gắn giao dịch theo migration trước và ẩn khách vừa tạo bằng archived_at khi không có giao dịch khác hoặc dữ liệu liên quan. Lịch sử giao dịch được giữ theo cơ chế immutable hiện có. Đối tác có sẵn không bị ẩn.

Kiểm thử trigger trên PostgreSQL nhúng PGlite đạt năm trường hợp: khách mới, khách có sẵn, có giao dịch khác, có lời hẹn khác, khác sổ. Không kết nối Supabase để apply migration.

## Vòng 9

Hosting dùng fallback rewrite cho /ai và các đường dẫn con không phải file. Public assets được phục vụ trước fallback; /ai/_expo và /ai/assets không bị đổi thành HTML khi thiếu file. Hai thư mục asset có Cache-Control public, max-age=31536000, immutable; shell, manifest và service worker dùng no-cache. Proxy bỏ qua auth cho /ai và các đường dẫn con.

Transcribe chuẩn hóa MIME bằng cách bỏ tham số codecs, trim và chuyển về chữ thường. Tệp chuyển tới OpenAI giữ tên và bytes, dùng MIME đã chuẩn hóa. Test gồm Safari audio/mp4 với .mp4/.m4a và Chrome audio/webm;codecs=opus.

240 test đạt ở 49 file, typecheck và lint sạch. Test cấu hình bằng Next testing API xác nhận rewrite và cache header. Đã thử HTTP trên localhost:3102: /ai và /ai/khong-ton-tai trả 200 HTML có div id=root, manifest trả 200 application/manifest+json, asset thiếu trả 404. public/ai của Track B chưa có trong worktree, nên kiểm tra HTTP dùng shell và manifest mẫu tạm, đã xóa sau kiểm tra. Cần kiểm tra tiếp bản export thực sau khi merge Track B.

## Vòng 10

Các commit theo bước chính: 8b3e297 (số tiền bằng chữ, 33 ca), c845dce (vision v2), b60236b (agent nhận ảnh + import), 6371d65 (transcribe và số nói), 295c02b (eval runner). Các commit tiếp theo bổ sung kiểm tra, giữ tên/loại giao dịch theo câu gốc, sửa chấm tool trong chuỗi tool gọi, fallback vision và kiểm tra import lặp.

Vision phân loại trước, trích xuất structured ScanDoc hoặc trang sổ với detail high, kiểm tra số bằng code và đọc lại tối đa một lượt khi checks sai. Model mặc định gpt-5.5-pro, reasoning medium; đã xác nhận model hiện diện trong tài khoản và thử Responses API. Timeout 90 giây mỗi request model. Khi Pro lỗi kết nối hoặc timeout, chuyển gpt-5.5 cho phần còn lại của pipeline. OPENAI_VISION_MODEL cho phép chọn model khác. Ảnh không rõ vai trò cửa hàng chỉ trả thẻ và hỏi bên mua/bán.

POST /api/ai/agent/image nhận ảnh tối đa 8 MB, tạo đề xuất cần xác nhận, giữ MST/địa chỉ trong ghi chú và điện thoại khi tạo khách. Trang sổ rõ dữ liệu tạo một action import cho cả trang, dùng lại public.import_lines trong transaction confirm có khóa và lưu kết quả idempotent. ConfirmResult.import.entryIds là danh sách để hoàn tác qua các endpoint void hiện có. Migration 20261202000010_agent_import.sql chỉ viết, đã parse SQL/PLpgSQL, chưa apply theo yêu cầu. Lead đã cho phép viết migration bổ sung vì constraint và RPC hiện tại chưa hỗ trợ kind import.

Transcribe mặc định gpt-transcribe, prompt gồm tối đa 50 đối tác mới nhất của chính sổ và từ vựng bán hàng. Chuẩn hóa tên theo danh sách, sửa lỗi một ký tự khi chỉ có một tên phù hợp, giữ nguyên số nói bằng chữ trong transcript. Parser nhận năm mươi nghìn, năm chục, một triệu rưỡi và 1 triệu rưỡi. Dates có thứ 6, cuối tháng, 15 ngày và mùng 5.

Eval thật ở worktree riêng /tmp/modebt-r10-eval, cổng 3109, Supabase + OpenAI thật, tài khoản ẩn danh riêng và seed 52 đối tác. Bộ agent có 67 ca, model text gpt-5.4-mini; voice dùng 40 tệp/đáp án từ worktree Track B. Báo cáo tổng hợp và hai JSON gốc nằm trong eval/results/.

- Agent: 57/67 ca đúng toàn bộ, field accuracy 191/205 = 93,17%; p50 2.360 ms, p95 3.977 ms.
- Voice: 23/40 ca đúng toàn bộ sau agent, field accuracy 103/128 = 80,47%; WER 3,40%, CER 1,29% (CER bỏ dấu/khoảng trắng, WER giữ dấu). Tổng transcribe + agent p50 4.370 ms, p95 7.233 ms.
- OCR ảnh thật: 0/1 chứng từ đúng toàn bộ, 12/19 trường = 63,16%, checks OK 4/6, 158.924 ms, bốn lần gọi model gồm fallback sau timeout Pro. Nhiều chữ số vẫn sai nhưng tự nhất quán về toán học. Cần đối chiếu ảnh trước khi xác nhận. Đây là kết quả đo, chưa đạt độ chính xác để bỏ bước kiểm tra.
- Chưa chạy bộ OCR tổng hợp của Track B trong lượt đo này. Eval không xác nhận ghi sổ; import thật cần lead review/apply migration trước.

Kiểm tra cuối: npm test đạt 294/294, 55 file; tsc và lint sạch. Lint bỏ qua public/ai là bundle Expo đã sinh. Test gồm đọc số, checks hóa đơn thật, retry/fallback, ảnh và quyền viewer, confirm import/replay, kiểm tra route ảnh, và scorer. Không deploy hoặc apply migration.

## Vòng 12

OCR viết tay có bbox/crop ×3, hai lượt đọc ô độc lập, vote kèm cảnh báo confidence ≤0,4, solver chỉ nhận nghiệm duy nhất tối đa hai chữ số, budget model 28 giây và decode lossless. Model mặc định đổi gpt-5.5 → gpt-6.2-sol; OPENAI_VISION_MODEL vẫn ưu tiên. Không sửa contract/mobile/components, không migration/deploy.

Code chốt `12e7f89`; các bước chính `bf938cc`, `3bd7853`, `fe94a2b`, `c8c03af`, `3819257`, `c032fd0`, `b0389af`, `13423e9`. Test tuần tự: 336/336 (59 file), typecheck/lint/diff-check sạch.

Eval thật QA riêng 3121: bộ cũ 34→36/41, field 99,31→99,24%, p95 14.355→28.504 ms; bộ khó 19→37/40, field 93,58→99,67%, p95 18.668→17.341 ms. Baseline hard là JSON Track B trên main/3122, sau dùng đúng dataset đã commit 7a7c4aa. Trung bình model calls cũ 2,10→10,43 (sau chỉ 40 response có bộ đếm), khó 2,23→14,40. Bộ cũ sau có 1 timeout502 tính trượt nhưng không có field checks; không coi field accuracy là cải thiện. Ảnh thật 5/5 ô tiền đúng, vẫn trượt hai trường chuỗi. Bộ khó còn hai invoiceNo và một amount sai.

Chi tiết cách đo, giới hạn, commit và bốn JSON gốc: [eval/results/round12-a.md](../eval/results/round12-a.md). Lead merge Track B trước A để có runner --set/dataset. Cần tiếp tục xử lý timeout, lỗi số ít còn lại và chi phí nhiều crop; chưa bỏ bước đối chiếu ảnh của người dùng.

## Vòng 14 — Agent tools, skills và kế hoạch hàng loạt

Làm trên track-a sau fast-forward main `f0ca00b`. Chỉ test giả lập: không dùng API key thật, không next dev, OpenAI/eval/Supabase/tomorrow.io.vn thật; không deploy, không apply hoặc tạo migration, không sửa public/ai hay màn trống. Không merge vào main.

Các commit theo phần:

- `bf79eb3`: contract Round 14, sáu phép tra cứu typed và ba skill code thuần.
- `8f36cd3`: persona mình/bạn, giữ 13 tool cũ + sáu read tool + run_skill/load_skill/propose_plan; ba file prompt, vòng lặp và kiểm tra nguồn số.
- `c6f065d`: lưu Plan bằng plan_id trong proposal JSONB của từng agent_actions; API confirm/undo theo shop + user, lỗi từng mục độc lập, dùng lại confirmAction/RPC và void_entry hiện có.
- `64d6f2a`: kiểm tra nguồn tham số, chặn mục lặp, xếp hạng theo hạn thực tế và so sánh tổng lời lỗ tháng.
- `1287cb7`: không đoán ngày hẹn thiếu; hỏi lại và nhận ngày theo ngữ cảnh skill. Kế hoạch trả xét hạn quá hạn và 30 ngày tới.
- `c87e486`: prebuild nhúng ba Markdown vào module TS tĩnh; loader không cần filesystem trên Vercel. Unit test kiểm tra nội dung nhúng khớp Markdown. Chỉ chạy generator/check, không chạy next build.
- `1b22773`: PlanCard có checkbox, tổng chọn, xác nhận phần chọn, kết quả/lỗi từng dòng, bỏ qua và hoàn tác khoản ghi của lô; read cards entries/aging/ranking/compare/forecast; mock dùng chung code tính toán, API mobile và E2E. Shared được sinh lại từ source main hiện tại, gồm mock/todos trước đó chưa đồng bộ.

Logic đáng chú ý: trả NCC theo hạn sớm nhất, giữ reserve, không cộng trùng vốn lưu động/tiền dự thu thành tiền có thể chi; trần 10 mục và kẹp phần trả theo số dư từng NCC. Đơn thường vẫn tối đa hai action. FIFO aging bốn nhóm; tìm giao dịch giới hạn 30; ranking giới hạn 10. Code phát hiện nghi trùng (cùng đối tác/loại/tiền trong 10 phút), khoản bất thường (hơn 5 lần trung vị, ít nhất ba mẫu). Viewer chỉ đọc, không đề xuất/confirm/undo ghi. Khi load prompt skill, model chỉ nhận và được thực thi các tool trong allowlist, tối đa sáu lượt; code skill dừng sau run_skill. Free text cuối của prompt skill qua number-guard và tập số nguồn chính xác; số tự cộng, số gần đúng lệch nguồn, câu nói đã ghi trước xác nhận, OTP/PIN bị bỏ để giữ lời trả lời an toàn. suggestions luôn rỗng.

Kiểm tra tuần tự cuối:

- Web `npx tsc --noEmit`: sạch; `npx vitest run`: **378/378, 62 file**; `npm run lint`: không lỗi/cảnh báo.
- Mobile `npx tsc --noEmit`: sạch; `npx vitest run`: **152/152, 27 file**; `EXPO_NO_DOTENV=1 npm run lint`: sạch; `npm run check:shared`: đạt.
- `EXPO_NO_DOTENV=1 npx playwright test -c playwright.ai.config.ts`: **7/7**, mock export cổng 8086, không chạy PWA config. Ca mới: hỏi kế hoạch trả NCC → bỏ tích một dòng → xác nhận N−1 mục → kết quả → hoàn tác cả lô; kiểm tra không tràn ngang và button/checkbox ≥44 px. Request ngoài localhost bị chặn trong ca Plan.
- `node scripts/sync-agent-skills.mjs --check` và `git diff --check`: đạt.
- Fake AI test gồm load_skill → get_party → search_entries → diễn giải, chặn số bịa/thông báo ghi trước xác nhận/tool trái allowlist, trần sáu lượt, schema/nguồn/duplicate propose_plan. Plan service test: bỏ chọn, lỗi riêng lẻ, replay/retry/undo idempotent, foreign IDs/edits và viewer bị chặn. Không xác nhận chất lượng model thật hoặc RLS/RPC trên Supabase thật trong vòng này.

Ảnh 390×844:

- `/private/tmp/claude-501/s/179737213771/scratchpad/r14/plan-review-390.png`
- `/private/tmp/claude-501/s/179737213771/scratchpad/r14/plan-confirmed-390.png`

Giới hạn/còn lại để lead biết:

1. Schema hiện có chỉ lưu doanh thu/giá vốn/chi phí theo tháng. get_profit today/week/custom không trùng tháng đầy đủ và so sánh lợi nhuận tuần trả thiếu dữ liệu; không chia đều tổng tháng thành doanh thu/giá vốn ngày. Compare tháng dùng tổng đã nhập, không giả số theo ngày. Muốn lời lỗ ngày/tuần thật cần nguồn doanh thu/giá vốn/chi phí chi tiết, ngoài phạm vi không migration.
2. Chốt sổ đối chiếu tiền mặt đã đếm với snapshot gần nhất, ghi rõ chưa phân loại kênh thu/chi; không tự coi mọi giao dịch là tiền mặt.
3. Theo contract brief, undo lô chỉ void entryIds được tạo. Lời hẹn độc lập, cập nhật tiền mặt, thêm đối tác và thao tác hủy không có đảo ngược hàng loạt; UI nêu rõ khi lô có các loại này. Kế hoạch trả NCC thuần entry được hoàn tác cả lô. Mỗi mục confirm có transaction/idempotency riêng, cả lô không phải một transaction; lỗi không hủy các mục đã thành công.
4. Mock/fake tests đã đạt; chưa chạy dịch vụ/model thật, chưa thử deploy/build Vercel theo giới hạn nhiệm vụ. Không env mới, không migration cần apply.
