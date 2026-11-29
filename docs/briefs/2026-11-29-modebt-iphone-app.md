# Brief: ứng dụng iPhone Modebt (Expo) — 2026-11-29

Thiết kế đã chốt: 9 artboard `design/canvas/project/iPhone-*.dc.html` (canvas https://claude.ai/artifact/NQn683T27Ebxb5d7FEz7Yf). Xem có ảnh: `python3 design/canvas/preview.py` rồi mở `design/canvas/preview/iPhone-Overview.html`.
- Sổ hôm nay (Overview), Khách hàng, Ghi bằng giọng nói (Entry), Nhà cung cấp, Báo cáo, Nhắc thanh toán, Đang nghe (Listening), Kiểm tra khoản ghi (Review), Nhập bằng tay (Manual).
- Thanh điều hướng dưới 5 mục: Hôm nay · Khách · **Ghi giọng nói** (giữa, nổi bật) · Cần trả · Báo cáo.
- Quy tắc chung: `design/canvas/BRIEF.md` — font **Momo Trust Sans** (đã có ở `public/fonts/momo-trust-sans-*.ttf`), màu #A50064, KHÔNG dùng chữ "nợ" trên giao diện (dùng chưa thu, cần trả, mua chịu, nhập hàng chịu, nhận tiền, nhắc thanh toán), "quét mã bằng MoMo" (không ghi VietQR), dữ liệu mẫu chỉ tên doanh nghiệp, chân trang "Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo". Không dùng logo/tên MoMo trong logo Modebt.

Backend đang chạy: https://tomorrow.io.vn (Next.js 16 + Supabase `fnqtafjddmcprmxnwvcu`). Hợp đồng `lib/contracts.ts` (lead vừa bổ sung, đọc kỹ): xác thực bằng `Authorization: Bearer <access_token>` cho app điện thoại, `POST /api/ai/transcribe` → `TranscribeResponse`, `ParsedEntry.dueDate`. Không sửa contract; cần đổi thì ghi đề xuất vào báo cáo.

Global: tiền là số nguyên VND; chữ ≥ 16px, vùng chạm ≥ 44pt; tiếng Việt có dấu; mỗi task commit riêng; cuối cùng test/tsc/lint sạch.

## Track A — backend cho app điện thoại (worktree ~/so-no-a, branch track-a, cổng 3102) — pane w17:p2
1. `lib/server/supabase.ts` + `lib/server/auth.ts`: nếu request có `Authorization: Bearer <jwt>` thì tạo Supabase client với header đó (RLS vẫn theo user), không có thì dùng cookie như cũ. Áp dụng cho mọi route đã xác thực. Test: bearer hợp lệ, bearer sai → 401, cookie vẫn chạy. `proxy.ts` không được chặn/ghi cookie sai khi có bearer.
2. `POST /api/ai/transcribe` (`app/api/ai/transcribe/route.ts`): yêu cầu đăng nhập (bearer hoặc cookie), nhận multipart field `audio`, giới hạn 4 MB và loại file (m4a/aac/mp4/webm/wav), gọi OpenAI transcription (model cấu hình qua env `OPENAI_TRANSCRIBE_MODEL`, mặc định `gpt-4o-mini-transcribe`, `language: "vi"`), trả `{ text }`. Không có key → 503 với thông báo tiếng Việt. Không lưu file âm thanh. Test bằng client giả.
3. `parse-entry`: trả `dueDate` theo contract (đã bỏ kiểu cục bộ); thêm test "nhập … hẹn 15 ngày" → dueDate đúng theo giờ Việt Nam.
4. Thêm rate limit đơn giản cho transcribe nếu dễ (theo user, ví dụ 30 lần/giờ) hoặc ghi đề xuất.
5. Báo cáo `docs/track-a-report.md` (mục mới). KHÔNG đụng thư mục `mobile/`.

## Track B — app Expo (worktree ~/so-no-b, branch track-b) — pane w17:p3
1. Tạo app trong `mobile/` (Expo SDK mới nhất, TypeScript, expo-router). Đọc tài liệu Expo bản đã cài trước khi viết route. Chạy được bằng Expo Go trên iPhone thật (không cần native module ngoài Expo Go). Font Momo Trust Sans qua `expo-font` (copy ttf).
2. Đúng 9 màn theo artboard + thanh điều hướng dưới. Dùng chung `lib/contracts.ts` (import qua path alias hoặc copy kiểu bằng script, ghi rõ cách làm). API client `mobile/lib/api.ts` gọi `EXPO_PUBLIC_API_URL` (mặc định https://tomorrow.io.vn) với bearer token.
3. Phiên: Supabase anonymous sign-in bằng `@supabase/supabase-js` + AsyncStorage (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — lấy giá trị publishable từ `.env.local`, KHÔNG dùng service role). Lần đầu: màn mở sổ (Bắt đầu sổ mới / Xem thử với dữ liệu mẫu qua `POST /api/demo/seed`).
4. Ghi giọng nói: `expo-audio` ghi m4a → `POST /api/ai/transcribe` → `POST /api/ai/parse-entry` → màn Kiểm tra (sửa được loại, khách/NCC, số tiền, hạn trả) → `POST /api/entries`. Có "Nói lại", "Nhập bằng tay", hoàn tác sau khi lưu. Xin quyền micro với câu giải thích tiếng Việt.
5. Nhắc thanh toán: `POST /api/ai/reminder`, gửi bằng share sheet (Zalo/SMS) + sao chép; ghi `POST /api/reminders`. Link xem sổ mở bản đối chiếu web.
6. Chế độ mock (`EXPO_PUBLIC_MOCK=1`) để chạy khi backend Track A chưa xong; test đơn vị cho api/mock và các hàm định dạng; chạy được `npx expo start` và xuất web (`npx expo export -p web`) để chụp ảnh `docs/screens/iphone-*.png` ở 390×844 khớp artboard.
7. Không sửa `lib/contracts.ts`, `lib/core/**`, `lib/server/**`, `app/**`, `supabase/**`. Báo cáo `docs/track-b-report.md` (mục mới), ghi cách chạy trên iPhone.

## Lead
Review, merge A rồi B, deploy backend (cần người dùng đồng ý), thử app trên iPhone thật qua Expo Go, báo người dùng.
