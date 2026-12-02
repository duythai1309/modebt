# Session + lịch sử chat — B1–B4

Worktree `/Users/phamduythai/so-no-session`, branch `fix/session-history`, từ `merged-track-c` (`b3cad39`).

## Đã sửa

- **B1:** Bảng append-only `agent_turns`, RLS theo shop và user, GET/POST `/api/ai/history` phân trang keyset tối đa 50 lượt. Append cùng ID không nhân bản. Client đọc khi mở/focus, nối lượt hoàn tất, cache offline tối đa 100 lượt theo shop + UID; không gửi ảnh hay OCR nháp. Guard shop/UID ngăn hàng đợi ghi vào tài khoản khác sau khi đổi phiên.
- **B1 trạng thái:** Proposal/result/hủy/hết hạn được đối chiếu từ server, bao gồm giao dịch hoàn tác và PlanCard. Đã xác nhận ở máy khác không trở lại thành đề xuất có thể ghi. Offline chưa đối chiếu được thì khóa xác nhận, giữ hội thoại.
- **B2:** Bỏ ngày/timer nửa đêm khỏi provider/cache; thêm vạch ngày giờ Việt Nam. Lịch sử cũ chưa gắn UID không tự nhập: vào tài khoản → “Nhập lịch sử cũ trên máy này”, đọc cảnh báo và đồng ý nhập. Không xóa bản cũ.
- **B3:** Cookie được kiểm tra lại khi focus/401, không ghi nhớ thất bại vĩnh viễn. Ưu tiên tài khoản thường hơn phiên ẩn danh; lỗi mạng hiện thử lại, không tự tạo sổ. `/ai` có email magic link/OTP, nhãn tài khoản/sổ và lựa chọn chủ động dùng sổ tạm. Request ghi không tự retry sang tài khoản khác sau 401.
- **B4:** Anonymous dùng `updateUser({email})` + xác minh `email_change`, giữ UID/shop. Email đã tồn tại mới đăng nhập tài khoản đó với cảnh báo không gộp sổ. Lỗi mạng/cập nhật không chuyển tài khoản. Callback chỉ quay lại `/ai` hoặc `/so`.

## Commit triển khai

- `cd41c54`: nâng cấp tài khoản ẩn danh bằng email.
- `cf0ee45`: API lịch sử, trạng thái server, migration.
- `f3047a7`: kiểm tra lại phiên, sổ tạm cần người dùng chọn.
- `2e2b15b`: guard tài khoản khi đồng bộ, callback đăng nhập.
- `fab1947`: đồng bộ hội thoại qua thiết bị/ngày, cache theo tài khoản.
- `cc0e3da`: UI tài khoản/email, ngày chat, trạng thái thẻ và E2E mock.

## Kiểm thử

Tất cả lệnh chạy với `OPENAI_*`, `SUPABASE_*`, `NEXT_PUBLIC_SUPABASE_*`, `EXPO_PUBLIC_SUPABASE_*` bị loại khỏi môi trường, `EXPO_NO_DOTENV=1`. Không `.env.local`, không server/API thật.

| Kiểm tra | Kết quả |
| --- | --- |
| Root tsc | Đạt |
| Root npm test | **485/485**, 72 file |
| Root lint | **0 lỗi**, 7 warning có sẵn ở eval/sim/client-image-bytes.mjs và lib/server/ai/agent-answer.test.ts |
| Mobile tsc | Đạt |
| Mobile npm test | **171/171**, 32 file |
| Mobile lint | Đạt, không warning |
| Mobile check:shared | Đạt |
| Mobile playwright.ai.config.ts | **11/11**, 41,6 giây |

Test bao gồm fake auth, nâng cấp/collision/lỗi mạng, API cần auth + cách ly shop/user + phân trang + idempotency + phiên đổi, trạng thái xác nhận/hoàn tác/hết hạn, merge cache/server, không đổi key qua ngày, offline khóa xác nhận. E2E dùng hai browser context cùng sổ, reload qua nửa đêm Việt Nam. Đã quan sát test fail trước khi sửa B1/B2/B3/B4. Đồng bộ lại mobile/shared/vi.ts từ nguồn để check:shared đạt.

## Người dùng / lead cần làm

1. Review và **tự apply** `supabase/migrations/20261203000012_agent_turns.sql`. Migration chỉ viết, **chưa áp dụng**; API lịch sử thật cần bảng này.
2. Supabase Auth: bật Email và **Manual Linking** để nâng cấp anonymous; giữ Anonymous Sign-ins nếu dùng sổ tạm. [Hướng dẫn Supabase](https://supabase.com/docs/guides/auth/auth-anonymous/convert) yêu cầu Manual Linking và xác minh email khi chuyển anonymous thành tài khoản email.
3. Allowlist redirect trên origin triển khai tới `/auth/callback` (bao gồm `?next=/ai`) và `/ai` cho PWA PKCE. Trong template Magic Link / Change Email thêm `{{ .Token }}` nếu cần nhập OTP ngay trong PWA. Link cần mở trong trình duyệt đã gửi yêu cầu. Kiểm tra cấu hình xác nhận đổi email của dự án.
4. Sau khi lead tích hợp/cập nhật web/PWA, đăng nhập **cùng email** trên hai thiết bị. Anonymous được nâng cấp giữ UID/shop; email đã có tài khoản có sổ riêng, không tự gộp. Lịch sử cũ trên máy nào cần nhập có xác nhận từ máy đó.
5. Smoke thực tế sau cấu hình: nâng cấp sổ tạm, OTP PWA, cùng email hai thiết bị, xác nhận/hoàn tác rồi focus thiết bị kia. Task này chỉ fake/mock, chưa kiểm chứng Auth/SMTP hay RLS thật.

Không deploy, không áp dụng migration, không merge main, không sửa main worktree.

## Cập nhật 2026-12-03: đăng nhập bằng số điện thoại (demo, thay email)

- Theo yêu cầu người dùng (bản demo cho BGK, chưa xét an toàn dữ liệu): nhập **chỉ số điện thoại**, không OTP/mật khẩu. Cùng số trên điện thoại và máy tính = cùng tài khoản, cùng sổ và lịch sử.
- `POST /api/session/phone {phone}`: số → email nội bộ `sdt<số>@phone.modebt.test` (service role). Phiên ẩn danh hiện tại được gắn số (giữ UID/sổ); số đã có tài khoản thì mở tài khoản đó (sổ tạm không gộp); chưa có phiên thì tạo tài khoản mới. Phiên được tạo bằng `admin.generateLink(magiclink)` + `verifyOtp(token_hash)`: cookie cho web/PWA, trả `tokenHash` cho app native (bearer).
- UI: `/login`, thẻ “Dùng chung sổ với điện thoại” ở Cài đặt (web), màn tài khoản trong `/ai`. Đã bỏ luồng email (`/api/session/email`, `/api/session/verify`). Không cần cấu hình SMTP/Manual Linking.
- Cần `SUPABASE_SERVICE_ROLE_KEY` trên môi trường chạy. Chỉ kiểm thử fake/mock; chưa chạy với Supabase thật.
