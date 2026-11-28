# Sổ Nợ — sổ ghi nợ điện tử cho tiểu thương (design)

Ngày: 2026-11-28 · Trạng thái: đã duyệt trong chat · Giai đoạn 1: webapp · Giai đoạn 2: mobile (Expo)

## 1. Vấn đề

Chủ tiệm tạp hóa ở Việt Nam bán chịu cho khách quen mỗi ngày nhưng quản lý công nợ bằng sổ giấy và trí nhớ.
Hậu quả: thất thoát tiền, kẹt dòng tiền nhập hàng, ngại đòi nợ vì sợ mất lòng khách, tranh chấp "tôi trả rồi mà".
Họ cần ghi nợ nhanh như viết sổ, minh bạch với cả hai bên, và thu hồi nợ mà không sứt mẻ quan hệ.

Người dùng chính: chủ tiệm tạp hóa / sạp chợ (thường 35–60 tuổi, dùng điện thoại, ít thời gian khi đông khách) và người nhà phụ bán.
Người dùng phụ: khách mua chịu (chỉ xem sổ của mình qua link, không cần tài khoản).

## 2. Bài học từ Khatabook (REA trên nguồn công khai, chưa kiểm chứng trên app)

- Lõi: mỗi khách một trang sổ, hai thao tác "Đưa/Nhận", số dư tự tính.
- Nhắc nợ: chủ tiệm bấm "Nhắc" và gửi qua WhatsApp/SMS từ máy mình, kèm link trả tiền UPI. Nhắc tự động (SMS/WhatsApp) có sau, thuộc gói trả phí.
- Mô hình: ghi sổ miễn phí, kiếm tiền từ SaaS trả phí và cho vay dựa trên dữ liệu sổ.
- Khoảng trống ở Việt Nam: Sổ Bán Hàng, Sapo 365, POS Mua đây có sổ nợ nhưng là phần mềm bán hàng đầy đủ.
  Chưa có app cho **khách cùng xem sổ** và **ghi nợ bằng giọng nói tiếng Việt**.

## 3. Phạm vi giai đoạn 1 (webapp)

Có:
1. Đăng nhập chủ tiệm (Supabase Auth: email OTP cho dev; số điện thoại test của Supabase; SMS OTP thật để sau).
2. Quản lý khách: thêm, sửa tên/SĐT/ghi chú, tìm kiếm không dấu.
3. Ghi nợ / Nhận tiền: số tiền, danh sách món (tùy chọn), ghi chú, thời điểm.
4. Sửa sai bằng "hủy + ghi lại" (không sửa/xóa thẳng), có lý do hủy.
5. Hẹn ngày trả và nhật ký nhắc nợ.
6. Soạn lời nhắc 3 giọng, chia sẻ qua Zalo / SMS / sao chép, kèm link xem sổ và VietQR.
7. Trang khách xem sổ công khai qua link bí mật, chỉ đọc, có VietQR; chủ tiệm thu hồi link được.
8. Báo cáo: tổng nợ ngoài, chia theo tuổi nợ (0–7, 8–30, >30 ngày), danh sách nên thu trước.
9. AI: ghi nợ bằng giọng nói, soạn lời nhắc khéo, cảnh báo khách rủi ro.
10. Cài đặt: tên tiệm, tài khoản ngân hàng nhận tiền (mã BIN, số TK, tên chủ TK).

Không có (để sau): gửi nhắc tự động qua Zalo ZNS/SMS brandname, đối soát tiền về tự động, nhiều tiệm/nhân viên có quyền riêng, kho hàng, cho vay, app mobile.

## 4. Kiến trúc

- Next.js (App Router, TypeScript, Tailwind), mobile-first, deploy Vercel.
- Supabase: Postgres + Auth + RLS. Mọi bảng có `shop_id`; RLS chỉ cho chủ tiệm (`shops.owner_id = auth.uid()`) đọc/ghi.
- Trang khách xem sổ: route server dùng service role, chỉ đọc theo `share_links.token`, trả về dữ liệu đã lọc (không lộ khách khác, không lộ SĐT).
- AI: OpenAI API gọi từ server (`OPENAI_API_KEY`, `OPENAI_MODEL` trong biến môi trường). Không có key → dùng luật và mẫu soạn sẵn.
- Giọng nói: Web Speech API (`vi-VN`) trên trình duyệt chuyển thành chữ; trình duyệt không hỗ trợ → gõ chữ.
- Giai đoạn 2: Expo dùng chung Supabase và các API route (API trả JSON theo `lib/contracts.ts`).

## 5. Dữ liệu (Postgres)

Tiền luôn là số nguyên VND (`bigint`). Thời gian `timestamptz`.

- `shops(id, owner_id → auth.users, name, bank_bin, bank_account, bank_account_name, created_at)`
- `customers(id, shop_id, name, name_search (không dấu, viết thường), phone, note, archived_at, created_at)`
- `entries(id, shop_id, customer_id, kind 'credit'|'payment', amount > 0, items jsonb [{name, qty, unit_price?}], note, occurred_at, created_by, source 'manual'|'voice', voided_at, void_reason, replaces_entry_id, created_at)`
- `promises(id, shop_id, customer_id, amount, due_date, status 'open'|'kept'|'missed', created_at)`
- `reminders(id, shop_id, customer_id, tone 'gentle'|'clear'|'firm', channel 'zalo'|'sms'|'copy', message, balance_at_send, created_at)`
- `share_links(id, shop_id, customer_id, token (≥ 24 ký tự ngẫu nhiên), revoked_at, created_at)`

Số dư khách = tổng `credit` − tổng `payment` của các entry chưa hủy. Tính trong code (và có view SQL để đối chiếu).

## 6. Logic thuần (không I/O, có unit test)

- `balance(entries)` → số dư.
- `aging(entries, now)` → nợ chưa trả chia theo tuổi (FIFO: tiền trả trừ vào khoản nợ cũ nhất trước).
- `riskScore(customer data, now)` → điểm 0–100 + danh sách lý do có mã (`overdue_days`, `missed_promises`, `balance_growing`, `no_payment_days`). Mức: thấp < 40 ≤ vừa < 70 ≤ cao.
- `vietqrPayload({bin, account, amount, memo})` → chuỗi EMVCo (NAPAS 247, CRC16-CCITT). Memo không dấu, ≤ 25 ký tự.
- `normalizeVi(text)` → bỏ dấu, viết thường; `matchCustomer(name, customers)` → ứng viên gần đúng.
- `parseAmountVi(text)` → hiểu "85k", "85 nghìn", "1 triệu 2", "1tr2", "50.000".

## 7. AI (nguyên tắc: code tính số, AI chỉ hiểu và viết)

1. `POST /api/ai/parse-entry` — vào: câu chữ (từ giọng nói hoặc gõ). Ra: `{customerName, kind, items[], amount, confidence}` theo JSON schema.
   Code kiểm tra: tổng món (nếu có đơn giá) khớp `amount`, gợi ý khách qua `matchCustomer`. Không có AI → `parseAmountVi` + luật đơn giản.
   Không bao giờ tự lưu: người dùng xác nhận trên màn hình.
2. `POST /api/ai/reminder` — vào: `customerId`, `tone`. Code gom sự kiện (số dư, ngày nợ cũ nhất, lần trả gần nhất, hẹn trả). AI viết ≤ 300 ký tự, xưng hô lịch sự hàng xóm.
   Code kiểm tra mọi con số trong câu đều có trong sự kiện; sai → mẫu soạn sẵn theo giọng.
3. `GET /api/ai/risk?customerId=` — điểm và lý do do code tính; AI chỉ viết 1 câu giải thích từ các lý do (fallback: ghép câu từ mã lý do).

Không gửi SĐT khách cho AI. Ghi log lỗi AI, không log nội dung.

## 8. Màn hình

1. `/` Trang chủ: tổng nợ ngoài, ô ghi nhanh (chữ + micro), danh sách khách (sắp theo nợ / trễ hạn / rủi ro, nhãn rủi ro), tìm kiếm.
2. `/customers/[id]`: số dư lớn, dòng thời gian, nút Ghi nợ / Nhận tiền / Nhắc / Hẹn trả, link xem sổ.
3. Bảng ghi nợ / nhận tiền (sheet): số tiền bàn phím số lớn, món nhanh, ghi chú. Bước xác nhận cho kết quả giọng nói.
4. `/customers/[id]/remind`: chọn giọng, xem trước, sửa tay, nút Zalo (`https://zalo.me/<sđt>` + sao chép), SMS (`sms:`), Sao chép.
5. `/s/[token]` Trang khách xem sổ: tên tiệm, số còn nợ, từng lần nợ/trả, VietQR có số tiền, ghi chú "Sổ do <tiệm> ghi".
6. `/reports`: tuổi nợ, top nên thu.
7. `/settings`: tiệm, ngân hàng (chọn từ danh sách BIN phổ biến), đăng xuất.
8. `/login`.

UI: tiếng Việt, chữ ≥ 16px, nút ≥ 44px, số tiền định dạng `85.000đ`, dùng tốt trên màn 360px.

## 9. Lỗi và an toàn

- Mọi API kiểm tra quyền chủ tiệm qua Supabase session; RLS là lớp chặn cuối.
- Validate đầu vào bằng zod (dùng chung schema trong `lib/contracts.ts`).
- Link xem sổ: token ngẫu nhiên, thu hồi được, `noindex`, không hiện SĐT.
- Không hard delete entry.

## 10. Kiểm thử

- Vitest: logic thuần (mục 6), validate AI output, fallback.
- Kiểm tra RLS bằng SQL (user A không đọc được dữ liệu user B).
- Playwright: đăng nhập test → thêm khách → ghi nợ → nhận tiền → soạn nhắc → mở link xem sổ.

## 11. Giai đoạn 2 (mobile)

Expo app dùng chung Supabase Auth và API; thêm ghi âm qua OpenAI transcription, chia sẻ native, thông báo đến hạn nhắc. Spec riêng khi bắt đầu.
