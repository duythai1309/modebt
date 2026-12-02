# Round 14 — Modebt AI: chatbot + AI Agent với tools & skills (2026-12-02)

Owner: Codex pane `techday-ux` (w17:p2), worktree `~/so-no-a` (branch track-a). Lead: Claude (w17:p1).

## Quyết định của người dùng (đã chốt)
- /ai ngoài Voice + OCR thêm: **tra cứu sâu**, **skill nhiều bước**, **tư vấn kinh doanh**. (Không làm "hỏi cách dùng app".)
- Kiến trúc **lai A + B**: chia đều skill — **3 skill viết bằng code** (code tính toàn bộ kế hoạch, model chỉ chọn skill + điền tham số + viết câu) và **3 skill viết bằng file prompt** (model đọc hướng dẫn rồi tự gọi tool cơ bản từng bước).
- Thao tác ghi hàng loạt: **1 thẻ Kế hoạch có ô tích**, bỏ dòng không muốn, bấm **1 nút "Xác nhận N mục"**, hoàn tác được cả lô.
- Giọng điệu theo system prompt AI MoMo (mục "Persona" dưới).
- **TUYỆT ĐỐI không dùng API key thật**: không `next dev` với .env.local, không gọi OpenAI, không chạy eval thật, không Supabase thật, không gọi API tomorrow.io.vn. Chỉ unit test với fake AI client, `EXPO_PUBLIC_MOCK=1`, Playwright mock. Không deploy, không apply migration, không đụng `public/ai`.

## Hiện trạng (đọc trước)
- `lib/server/ai/agent.ts` — vòng tool-calling tối đa 4 bước, `parallel_tool_calls:false`, fallback luật khi không có AI (`agentIntent`, `mockAgent` trong `lib/core/agent-mock.ts`), `resolveTurn` (`lib/core/agent-context.ts`), `MAX_ACTIONS = 2`.
- `lib/server/ai/agent-tools.ts` — 13 tool: đọc `find_party get_party list_due get_reports get_cash get_weekly get_capital`; ghi (chỉ đề xuất) `record_entry create_promise draft_reminder create_party update_cash void_entry`. Tham số hiện rất mỏng (`partyName`, `commandText`, `entryKind`).
- `lib/server/ai/agent-actions.ts` — lưu ProposedAction (TTL 15 phút), `confirmAction`, `cancelAction`.
- `lib/server/ai/chat.ts` + `lib/core/number-guard.ts` (`allowedNumbers`, `unbacked`) — chatbot cũ, chặn số không có nguồn.
- Contract `lib/contracts.ts` mục Round 8/10/12. UI: `mobile/ai/*` (AiApp, ActionCard, ResultCards, DocumentCard), state `mobile/lib/agent-state*`, mock client `EXPO_PUBLIC_MOCK=1`.

## 1. Persona (thay system prompt agent) — `lib/server/ai/persona.ts`
Dựa trên system prompt AI MoMo, chỉnh cho sổ cửa hàng:
- Tiếng Việt tự nhiên, ấm áp, tích cực, "cute vừa phải"; **xưng "mình", gọi "bạn"** (đổi mọi câu "Anh/chị…" trong agent + mock sang "bạn"; cập nhật test tương ứng).
- Ngắn gọn, đi thẳng vào câu hỏi ở câu đầu. Hướng dẫn thì chia bước/gạch đầu dòng.
- Nói về tiền/giao dịch: nghiêm túc, cẩn trọng, **không emoji**. Chào hỏi/trò chuyện nhẹ: tối đa 1 emoji.
- Thiếu thông tin → hỏi lại 1 câu ngắn, không đoán.
- **Không bao giờ nói như đã làm** khi chưa xác nhận ("Mình đã chuẩn bị…, bạn kiểm tra rồi bấm Xác nhận nhé", không phải "Đã ghi").
- Không xin/khuyến khích chia sẻ mật khẩu, OTP, PIN. Không hỗ trợ lừa đảo, đòi tiền kiểu đe doạ, giả mạo.
- Không làm được → nói rõ lịch sự + hướng thay thế. Kết thúc câu trả lời dài/tư vấn có thể hỏi "Bạn còn cần mình hỗ trợ thêm gì không?" (không phải mọi lượt).
- Giữ luật chữ cũ: không dùng chữ "nợ" trừ các cụm đã được duyệt "Nợ quá hạn", "Phải thu", "Phải trả"; dùng chưa thu, mua chịu, ghi sổ, thanh toán.
- Mọi số tiền/ngày chỉ được chép từ kết quả tool; model không tự cộng trừ.
- `AgentResponse.suggestions` luôn `[]` cho /ai (người dùng đã bỏ gợi ý).

## 2. Tool đọc mới / nâng cấp (typed params, zod, chạy ngay, trả card dữ liệu thật)
| Tool | Tham số | Trả về |
|---|---|---|
| `search_entries` | `partyName?`, `from?`, `to?` (YYYY-MM-DD), `kind?` (EntryKind), `minAmount?`, `limit≤30` | card `entries` (danh sách giao dịch) |
| `get_profit` | `period: today\|week\|month\|custom`, `from?`, `to?` | card `totals` (doanh thu, giá vốn, lời) — dùng lại `lib/core/finance` |
| `get_aging` | `role: customer\|supplier` | card `aging` (0–7, 8–30, 31–60, >60 ngày) |
| `rank_parties` | `role`, `by: balance\|overdue_days\|risk\|broken_promises`, `limit≤10` | card `ranking` |
| `compare_periods` | `metric: credit_sales\|collected\|paid\|profit`, `period: week\|month` | card `compare` (kỳ này vs kỳ trước, chênh lệch do code tính) |
| `cashflow_forecast` | `days: 7\|14\|30` | card `forecast` (tiền đang có + dự thu − dự trả theo ngày) |
Giữ 13 tool cũ. Thêm 3 tool điều phối skill:
- `run_skill` `{ name: CodeSkillName, args }` — chạy skill code (mục 3).
- `load_skill` `{ name: PromptSkillName }` — trả nội dung file prompt skill (mục 4) để model làm theo.
- `propose_plan` `{ title, items: [{ tool: <write tool>, commandText | params }] ≤10 }` — **ghi (chỉ đề xuất)**: từng item được validate/parse bằng code y như write tool đơn, gom thành 1 Plan.
Để tránh quá nhiều tool một lúc, có thể lọc tool theo nhóm khi gọi model (đọc/ghi/skill) — tuỳ bạn, nhưng phải có test.

## 3. Skill viết bằng code (A) — `lib/core/skills/*.ts` (thuần, test được)
1. `collect_priority` — "Hôm nay nên thu ai trước?": xếp khách theo hẹn hôm nay/quá hạn, số ngày quá hạn, số tiền, lỡ hẹn; trả card `ranking` + lý do ngắn cho từng người (do code sinh) + plan tuỳ chọn tạo lời hẹn.
2. `supplier_payment_plan` — "Lập kế hoạch trả NCC": lấy tiền mặt + tài khoản (+ vốn lưu động), các khoản phải trả sắp/đã đến hạn; phân bổ theo hạn sớm nhất trước, không vượt tiền đang có, chừa `reserve` (tham số, mặc định 0); trả Plan gồm các `record_entry` kiểu trả NCC + phần thiếu.
3. `end_of_day_close` — "Chốt sổ cuối ngày": tổng hôm nay (bán chịu, đã thu, đã trả, nhập), giao dịch nghi trùng; nếu người dùng nói số tiền mặt đếm được → tính chênh lệch và Plan `update_cash`.
Model chỉ chọn skill + tham số; mọi số, thứ tự, lý do là output của code.

## 4. Skill viết bằng file prompt (B) — `lib/server/ai/skills/*.md`
Mỗi file: frontmatter `name`, `description` (để model chọn), `tools` (danh sách tool được phép), rồi các bước. Loader `lib/server/ai/skills.ts` đọc lúc build (import tĩnh/raw, chạy được trên Vercel).
4. `reconcile_party.md` — "Đối chiếu với chị Lan": `get_party` → `search_entries` theo khoảng thời gian → giải thích số dư từng bước bằng số từ tool → nếu người dùng chỉ ra sai, `propose_plan` (void_entry / record_entry).
5. `business_advice.md` — "Tuần tới có đủ tiền không / có nên nhập thêm hàng": `cashflow_forecast` + `get_capital` + `get_profit` + `compare_periods` → khuyến nghị 2–3 ý, mỗi ý dẫn số từ tool; không hứa hẹn, không tư vấn vay.
6. `ledger_cleanup.md` — "Dọn sổ giúp mình": `search_entries` tìm trùng (cùng đối tác, cùng số tiền, cách nhau ≤10 phút) và giao dịch lạ (số tiền bất thường) → liệt kê → `propose_plan` void các dòng người dùng đồng ý.
Bắt buộc: câu trả lời cuối của skill prompt chạy qua `number-guard` với dữ liệu tool đã gọi; số không có nguồn → bỏ câu đó / trả lời an toàn.
Vòng tool-calling cho skill prompt: tối đa 6 bước (skill code vẫn 1–2 lời gọi).

## 5. Plan (xác nhận hàng loạt)
- Contract (thêm mục Round 14 trong `lib/contracts.ts`): `AgentCard` thêm `{ type: "plan", plan: AgentPlan }`, `AgentPlan = { id, title, skill, items: (ProposedAction & { checked: boolean; note?: string })[], totals?, expiresAt }`; card mới `entries | aging | ranking | compare | forecast`.
- `POST /api/ai/agent/plans/:id/confirm { itemIds: string[], edits?: Record<itemId, ConfirmAction> }` → xác nhận từng item bằng logic `confirmAction` sẵn có, trả `{ results: ConfirmResult[], failed: {itemId, error}[], undo: { entryIds: string[] } }`. Idempotent. Item lỗi không làm hỏng item khác.
- `POST /api/ai/agent/plans/:id/undo` → void các entry vừa tạo của lô (dùng void sẵn có).
- Lưu plan: ưu tiên dùng lại bảng `agent_actions` (mỗi item 1 row, `plan_id` trong payload jsonb) để KHÔNG cần migration. Nếu thật sự cần migration thì viết file `supabase/migrations/…012…` nhưng KHÔNG apply.
- `MAX_ACTIONS = 2` giữ cho lệnh đơn; Plan tối đa 10 mục.

## 6. UI `mobile/ai`
- `PlanCard.tsx`: tiêu đề + tên skill nhỏ ("Kỹ năng: Kế hoạch trả NCC"), danh sách dòng có ô tích (mặc định tích), tổng tiền các mục đang tích (code tính phía client từ số của server), nút chính "Xác nhận N mục", nút phụ "Bỏ qua"; sau xác nhận hiện kết quả từng dòng + "Hoàn tác cả lô". Nút ≥44px, a11y label.
- Card mới cho `entries / aging / ranking / compare / forecast` trong `ResultCards.tsx`, gọn, cùng style hiện có (A.* trong theme.ts). Màu tiền: phải thu xanh lá `A.in`, phải trả `A.out`.
- Không thêm gợi ý câu hỏi (người dùng đã bỏ). Không đổi màn trống.

## 7. Mock & test (bắt buộc, không key thật)
- Mock agent (`lib/core/agent-mock.ts` + mock client mobile): nhận diện câu cho 6 skill + 6 tool đọc mới, trả response mẫu (Plan + card) từ dữ liệu demo seed.
- Unit test server: fake `Ai` client trả tool_calls kịch bản (vd `load_skill(reconcile_party)` → `get_party` → `search_entries` → trả lời) để test vòng lặp, number-guard, giới hạn bước, propose_plan validate, plans confirm/undo idempotent, viewer không ghi được.
- Unit test thuần cho 3 skill code (phân bổ trả NCC không vượt tiền, thứ tự thu, chốt sổ chênh lệch).
- Test persona: không "Anh/chị", không "nợ" ngoài cụm cho phép, không "Đã ghi" trước khi xác nhận.
- Mobile: `npx tsc --noEmit`, unit, `npx playwright test -c playwright.ai.config.ts` (mock) + 1 spec mới: hỏi "Lập kế hoạch trả nhà cung cấp" → thấy PlanCard → bỏ tích 1 dòng → "Xác nhận N-1 mục" → kết quả → "Hoàn tác cả lô". Screenshot 390×844 vào `/private/tmp/claude-501/s/179737213771/scratchpad/r14/`.
- Web: `npx tsc --noEmit`, `npx vitest run` (hoặc lệnh test hiện có), lint.

## Bàn giao
Commit nhỏ theo phần trên track-a, báo lead: danh sách commit, kết quả test (số pass/fail), screenshot, những gì chưa làm. Không merge vào main, không deploy.
