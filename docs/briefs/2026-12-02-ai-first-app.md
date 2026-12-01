# Brief vòng 8: "Modebt AI" — app AI-first, AI làm thay bằng lời (2026-12-02)

Người dùng muốn một app MỚI tập trung vào AI: nói (hoặc gõ) "ghi anh Tuấn mua chịu 50k hẹn thứ 6", "nhắc cô Lan trả 200k", "hôm nay ai hẹn trả?", "nhập 2 thùng nước của đại lý Thành Công 600k hạn 15 ngày"… → AI dùng TOOLS để tra sổ và ĐỀ XUẤT thao tác; người dùng chỉ bấm xác nhận (có sửa số tiền/ngày, chọn đúng người, hoàn tác).
Contract: `lib/contracts.ts` mục "Round 8" — làm ĐÚNG, không tự sửa (cần đổi hỏi lead).

Nguyên tắc: (1) Không bao giờ ghi sổ khi chưa xác nhận. (2) Số tiền/ngày do code parse + validate, AI không tự tính. (3) Không dùng chữ "nợ". (4) Tên mơ hồ → luôn hỏi chọn. (5) Viewer (quyền chỉ xem) chỉ được tool đọc; tool ghi trả lời lịch sự là không có quyền. (6) Tiếng Việt tự nhiên, câu ngắn.

## Phân công
- **Lead (Claude, w17:p1)**: toàn bộ UX/UI app AI (mobile `mobile/ai/` components + màn), thiết kế luồng xác nhận, voice mode.
- **Track A (w17:p2, ~/so-no-a, track-a)**: backend agent + tools.
- **Track B (w17:p3, ~/so-no-b, track-b)**: phần còn lại phía app: biến thể app, client/state/mock agent, voice plumbing, test.

## Track A — backend (reset `git reset --hard main` trước)
1. `lib/server/ai/agent-tools.ts`: định nghĩa tools (JSON schema) + executor. Tool đọc gọi lại hàm server hiện có (listCustomers, getCustomer, calendar, reports, cash, weekly) theo shop người gọi. Tool ghi build `ProposedAction` (title/lines tiếng Việt có số thật, warnings, candidates qua normalizeVi; entry kind theo vai trò: khách → credit/payment, NCC → purchase/payout; "hẹn thứ 6/15 ngày/cuối tháng" → dueDate theo giờ VN, có test).
2. `lib/server/ai/agent.ts`: vòng tool calling (tối đa 4 bước), model hiện dùng, instructions tiếng Việt; trả `AgentResponse` (cards từ dữ liệu thật, suggestions). Fallback không AI: parse-entry hiện có + vài intent hỏi đáp (hẹn trả hôm nay, cần trả tuần này, tiền đang có, số dư của X).
3. Lưu pending actions: bảng mới `agent_actions` (migration MỚI, chỉ viết, KHÔNG apply — lead apply sau khi review) HOẶC bộ nhớ tiến trình nếu đủ cho demo — chọn bảng (đúng chuẩn production), RLS theo shop_members, TTL 15 phút, `used_at`.
4. Routes: `POST /api/ai/agent`, `POST /api/ai/agent/actions/:id/confirm`, `.../cancel` (cookie + Bearer). Confirm validate lại bằng schema hiện có rồi ghi qua đúng code path hiện tại (không viết lại logic ghi), idempotent, trả `ConfirmResult` + `undo`.
5. Mock web/mobile dùng chung: `lib/core/agent-mock.ts` (thuần, deterministic) hiểu ~10 mẫu câu (ghi bán chịu, nhận tiền, nhập hàng chịu có hạn, trả NCC, hẹn ngày, nhắc, thêm khách, hỏi hẹn hôm nay, hỏi cần trả tuần này, số dư của X, tên mơ hồ) trên dữ liệu mock — Track B dùng.
6. Test: tool args validate, tên mơ hồ, viewer bị chặn ghi, confirm sai shop/hết hạn/dùng 2 lần, sửa amount/dueDate, undo. tsc/lint/test sạch. Commit từng phần, báo cáo `docs/track-a-report.md` mục "Vòng 8". Không sửa `mobile/`, `components/`. Không deploy, không apply migration.

## Track B — app & phần còn lại (reset `git reset --hard main` trước)
1. Biến thể app: `mobile/app.config.*` đọc `EXPO_PUBLIC_APP_VARIANT` ("ai" → name "Modebt AI", bundle id `com.duythai201.modebt.ai`, icon/splash tạm dùng của Modebt, scheme `modebtai`). Root layout: variant ai → render `mobile/ai/AiShell` (lead sẽ thiết kế; tạo stub tối giản để chạy được) thay cho tab shell hiện tại; variant mặc định giữ nguyên app cũ. Script `npm run web:ai`, `export:web:ai`.
2. Client + state: `mobile/shared/contracts.ts` chép Round 8; `api.agent(req)`, `api.confirmAction(id, body)`, `api.cancelAction(id)`; mock gọi `lib/core/agent-mock.ts` của Track A (nếu chưa có thì mock tạm theo đúng type, đổi sau). `mobile/lib/agent-state.tsx`: `AgentProvider` + hook `useAgent()` ĐÚNG shape sau (lead dựng UI dựa vào đây):
   ```ts
   type AgentTurn =
     | { id: string; role: "user"; text: string; source: "text" | "voice" }
     | { id: string; role: "assistant"; response: AgentResponse };
   type ActionState = { status: "pending" | "confirming" | "done" | "cancelled" | "error"; result?: ConfirmResult; error?: string; edits: ConfirmAction };
   useAgent(): {
     turns: AgentTurn[]; busy: boolean; error: string | null;
     send(text: string, source?: "text" | "voice"): Promise<void>;
     actionState(id: string): ActionState;
     edit(id: string, patch: Partial<ConfirmAction>): void;
     confirm(id: string): Promise<void>; cancel(id: string): Promise<void>; undo(id: string): Promise<void>;
     reset(): void;
   }
   ```
   Giữ 20 lượt gần nhất, lưu hội thoại theo shop+ngày (AsyncStorage), làm mới sổ (ledger refresh) sau confirm/undo, mở share sheet Zalo/SMS khi kind reminder.
3. Voice: hook `useVoiceCommand()` → `{ state: "idle"|"listening"|"transcribing"|"error", level: number /*0..1 cho sóng âm*/, start(), stop() → Promise<string> }` dùng lại ghi âm + `/api/ai/transcribe` hiện có (mock trả câu mẫu).
4. Test đơn vị (state, edits, idempotent confirm, undo, lưu hội thoại) + e2e web (`EXPO_PUBLIC_APP_VARIANT=ai`, mock) sau khi lead đẩy UI. Chỉ sửa `mobile/` (+ docs). Không deploy.

## Lead
Contract (xong), UI/UX `mobile/ai/*` trên hook trên, review, merge, apply migration (sau review), build app "Modebt AI" lên iPhone.
