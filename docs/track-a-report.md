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
