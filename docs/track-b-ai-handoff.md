# Modebt AI — bàn giao Track B, vòng 8

Các commit tích hợp sớm: `4cca2f0` (variant + stub), `1a656b4` (client/state/mock), `c28d4e9` (voice + regression tests). Lead thay **chỉ giao diện** `mobile/ai/AiShell.tsx` (default export); root đã đặt `AgentProvider` bên trong `LedgerProvider` cho variant AI. App mặc định giữ shell cũ.

## Chạy bản AI

Trong `mobile/`:

```sh
EXPO_PUBLIC_MOCK=1 npm run web:ai
EXPO_PUBLIC_MOCK=1 npm run export:web:ai -- --output-dir .expo/ai-web
npx playwright test --config playwright.ai.config.ts
```

Dev AI cổng 8085, smoke AI cổng 8086; classic e2e cổng 8084. Không dùng 3100/3102. `EXPO_PUBLIC_APP_VARIANT=ai`: name Modebt AI, scheme modebtai, iOS/Android id `com.duythai201.modebt.ai`; icon giữ asset hiện có. Không thêm package.

## Hook để dựng UI

- Import `{ useAgent, AgentProvider, type AgentTurn, type ActionState }` từ `mobile/lib/agent-state.tsx`. Object `useAgent()` có đúng các field trong brief: turns/busy/error/send/actionState/edit/confirm/cancel/undo/reset. Không cần truyền props khác ngoài children cho provider.
- `send(text, "text" | "voice")` tạo hội thoại; không ghi ledger. Đợi load history trước khi gửi, tối đa 20 turn/request. History và action state ở AsyncStorage theo shop + ngày VN, provider reset khi shop/user/role/ngày đổi. Lần mount mới chờ các lần ghi history còn chạy của instance cũ.
- `actionState(id).edits` có mặc định amount/dueDate/message từ proposal. UI nên vẽ giá trị edits chồng lên proposal (proposal/lines gốc không bị mutate). Có candidates thì **không tự chọn**, kể cả chỉ một ứng viên fuzzy; gọi edit với partyId do người dùng chọn. `edit(id,{createParty:true})` đặt partyId=null; chọn partyId sẽ tắt createParty.
- Confirm/undo/cancel có single-flight; confirm thành công không gọi lại server lần hai. Mọi lỗi tác vụ được đưa vào ActionState.error (send/load dùng error chung), promise kết thúc để UI đọc state. Viewer không confirm/undo. Confirm kiểm tra amount/date/role/candidates/TTL trước khi gọi API; server vẫn là thẩm quyền cuối.
- Confirm và undo gọi ledger.refresh. Undo chỉ khi result.undo khác null; thành công đặt status=cancelled, result.undo=null, result.summary="Đã hoàn tác khoản ghi.". Reset xóa hội thoại tiến độ cục bộ và bỏ kết quả đọc đang bay; không tự hoàn tác ledger.
- Reminder confirm mở Share.share với message đã xác nhận (người dùng chọn Zalo/SMS nếu có). Không coi việc soạn hoặc đóng share sheet là đã gửi. Nếu share lỗi, action vẫn done và giữ result.reminder kèm error để UI có thể hiện nội dung/copy.
- Import `{ useVoiceCommand }` từ `mobile/lib/useVoiceCommand.ts` hoặc alias `mobile/lib/use-voice-command.ts`. Đúng shape `{state,level,start,stop}`; start():Promise<void>, stop():Promise<string>. Bắt lỗi start/stop trong UI; state chuyển error khi lỗi. Level 0..1, chỉ khác 0 khi listening. Hook không tự gửi transcript hay ghi ledger; UI gọi `send(await stop(),"voice")` khi người dùng kết thúc.
- Voice dùng expo-audio + beginRecording đã xử lý cấp quyền lần đầu, File/Blob upload và /api/ai/transcribe. Mock trả câu mẫu. Unmount/background hủy upload, dừng và dọn audio. Kết quả cũ không dừng/mutate phiên ghi mới. Tối đa 60 giây mỗi bản ghi theo recorder hiện có.

## Mock và phạm vi QA

`mobile/lib/agent-mock.ts` là adapter tạm vì `lib/core/agent-mock.ts` chưa có trên branch này. Nó trả đúng type, hỗ trợ một số mẫu đọc/ghi, ambiguity, confirm/cancel idempotent, TTL, viewer và tạo lời nhắc; không nhận là đủ toàn bộ bộ hiểu 10 intent của Track A. Cần thay/đối chiếu adapter này khi merge shared mock Track A. Chưa deploy/gọi backend thật/apply migration.

Theo phản hồi điều phối, chưa có commit UI AI: bàn giao hook + smoke stub trước. E2E tương tác với UI AI đầy đủ cần chạy sau khi lead thay AiShell. Unit tests kiểm tra state/edits/idempotence/undo/persistence/permission, mock và lifecycle voice. Suite classic được chạy riêng để kiểm tra app cũ.
