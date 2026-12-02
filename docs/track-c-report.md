# Track C — Vòng 11: Nguồn vốn + thiết kế lại Tổng quan / Khách hàng / Nhà cung cấp

Nhánh `track-c` (worktree `~/so-no-c`). Không push, không deploy.

## 1. Nguồn vốn (có thể điều chỉnh) + đưa vào AI
- **Contract** `lib/contracts.ts` mục "Round 11": `CapitalKind`, `CapitalSourceInput`, `UpdateCapital` (≤ 20 dòng, zod), `CapitalSource`, `CapitalSummary`; `AgentToolName` thêm `get_capital`. Đã `npm run sync:shared` (mobile/shared/contracts.ts, todos.ts).
- **Tính toán** `lib/core/capital.ts` (hàm thuần): `totalCapital`, `borrowed`, `ownerShare`, `monthlyInterest` (Σ round(amount × rate%)), `nextDue` (khoản vay đáo hạn sớm nhất ≥ hôm nay), `payableCoverage = (cash+bank)/totalPayable`, `workingCapital = cash + bank + totalOutstanding − totalPayable`, `week` (7 ngày tới: tiền đang có + khách hẹn trả − cần trả), `weekCoverSentence()`.
- **API** `GET/PUT /api/capital` (`app/api/capital/route.ts`, `lib/server/capital.ts`): PUT thay cả danh sách qua RPC `replace_capital_sources`; viewer → 403.
- **Dashboard**: ô "Nguồn vốn" trong block "Tình hình tiền" (tổng, % tự có/vay, lãi ~/tháng, thanh chia) → bấm mở panel sửa ngay trên trang (`components/sme/CapitalPanel.tsx` + `capital.css`): thêm/sửa/xoá dòng, chọn loại, số tiền định dạng 1.000.000, lãi %/tháng (1,2), ngày đáo hạn, tổng tạm tính. Lưu lạc quan + toast "Hoàn tác". Trống: "Chưa nhập nguồn vốn — thêm để AI tư vấn chính xác hơn".
- **AI**
  - Agent: read tool `get_capital` (`agent-tools.ts`, mock `lib/core/agent-mock.ts`) → card `totals` (Tổng vốn, Vay, Lãi/tháng, Vốn lưu động); câu "Tuần này có đủ tiền trả nhà cung cấp không?" → thêm card "7 ngày tới" (Tiền đang có, Khách hẹn trả, Cần trả NCC, Còn dư/Còn thiếu) và câu trả lời do code tính.
  - Todo AI (`lib/core/todos.ts`, kind `cash` để không vỡ icon mobile): độ phủ phải trả < 1 (khi đã nhập tiền đang có và chưa có cảnh báo thiếu 7 ngày), khoản vay đáo hạn ≤ 7 ngày (≤ 2 ngày = Gấp), lãi > 2%/tháng trong khi khách quá hẹn ≥ 500.000đ → "Thu X để giảm vay".
  - Chat: context có `capital` (đã tính sẵn) + hướng dẫn model; fallback trả lời câu hỏi vốn / đủ tiền trả. Ask-buy: thêm 1 lý do về lãi vay khi verdict ≠ yes.
- Test: `lib/core/capital.test.ts`, `lib/server/capital-route.test.ts`, thêm case trong `agent-mock.test.ts`, `todos.test.ts`, `chat.test.ts`; e2e `calendar.spec.ts` "Nguồn vốn tile".

## 2. Thiết kế lại theo block
Component chung `components/sme/ui/Block.tsx` + `block.css` (tiêu đề h2 + 1 dòng mô tả).

- **Tổng quan** `/so`: (1) Hôm nay cần làm (todo, 3 việc xếp ngang ở desktop) → (2) Tình hình tiền (Phải thu · Phải trả · Nợ quá hạn · Nguồn vốn · Tiền đang có) → (3) Lịch thu – trả (lịch/danh sách + chi tiết ngày) → (4) Ai cần chú ý (Khách quá hẹn | NCC sắp đến hạn 7 ngày) → (5) Phân tích (Tiền đang nằm ở khách | Đủ tiền trả NCC 7 ngày tới?) → Tiền về chờ gạch sổ.
  - Đã **bỏ** "8 tuần tới" (`WeeksCard`, `weekColumns`, CSS `.oi-weeks/.oi-col…`) và "Lịch trình 14 ngày tới" (`AgendaCard`, CSS `.ov-agenda*`). Bỏ luôn `BalancedColumns` (không còn dùng).
  - Chú thích lịch: "Có thu/Có trả" → **Phải thu / Phải trả**; tổng kỳ và chi tiết ngày cũng dùng Phải thu / Phải trả.
- **Khách hàng / Nhà cung cấp** (`PartyBook.tsx`): header → Tổng quan (KPI) → Cần xử lý (khách: Ưu tiên nhắc | Lời hẹn sắp tới; NCC: Các kỳ trả sắp tới | Lịch trả theo tuần) → Danh sách (tìm/lọc/sắp xếp + chi tiết) → Phân tích (khách: tuổi tiền | rủi ro | tuần này; NCC: phải trả theo NCC | gợi ý tài chính).
- Không tràn ngang ở 1440 / 1280 / 834 / 390 (`scripts/qa/r11-screens.mjs` in `overflowX 0` cho cả 3 trang).

## Màu (quyết định)
| Vai trò | Hex | Tương phản trên trắng |
|---|---|---|
| Phải thu | `#15803d` (xanh lá) | 5.02:1 |
| **Phải trả** | `#1d4ed8` (xanh dương — trước là cam đất `#c2410c`) | 6.70:1 |
| Quá hạn | `#b42318` (đỏ) | 6.57:1 |

- Nền nhạt phải trả `#e8effd` (chữ `#1d4ed8` 5.81:1); ô lịch phải trả `#f3f7ff / #dfe9fe / #c4d6fc`; "Cả hai" = nửa xanh lá / nửa xanh dương.
- Chữ tiền trong ô lịch đã tô màu dùng tông đậm `#166534` (5.23:1 trên `#bfe6cc`) / `#1e40af` (5.97:1 trên `#c4d6fc`) — trước đó xanh lá trên ô đậm chỉ 3.68:1.
- Xanh dương/xanh lá/đỏ phân biệt được với người mù màu đỏ–lục (đỏ và xanh lá vốn đã có thêm dấu "!" / nhãn chữ). Biến `--payable` (globals.css, nâu) được ghi đè trong `.ov` và `.pb`; không sửa `app/globals.css`. Báo cáo (`--rp-out`) cũng đổi để nhất quán.

## Ảnh
| Trang | Trước | Sau |
|---|---|---|
| Tổng quan 1440 | `docs/screens/r11-overview-before-1440.png` | `docs/screens/r11-overview-after-1440.png` |
| Tổng quan 390 | `r11-overview-before-390.png` | `r11-overview-after-390.png` |
| Khách hàng 1440 / 390 | `r11-customers-before-*.png` | `r11-customers-after-*.png` |
| Nhà cung cấp 1440 / 390 | `r11-suppliers-before-*.png` | `r11-suppliers-after-*.png` |
| Panel Nguồn vốn | — | `r11-capital-panel-1440.png` |

## Migration cần apply (lead, sau khi người dùng duyệt)
`supabase/migrations/20261202000011_capital_sources.sql` — bảng `capital_sources` (RLS: đọc `is_shop_member(shop_id,'viewer')`, ghi `'editor'`; `updated_at`, `updated_by`) + hàm `replace_capital_sources(sid, lines jsonb)` (security invoker, kiểm tra editor, ≤ 20 dòng, giữ `updated_at` khi dòng không đổi). **Chưa apply.** Phải apply trước khi deploy: GET /api/capital, agent, todos, chat, ask-buy đều đọc bảng này.

## Kiểm tra
- `npx tsc --noEmit` sạch; `npx vitest run` 51 file / 254 test pass; `npx eslint lib components app e2e` sạch. `npx eslint .` còn 65 lỗi có sẵn, tất cả trong `public/ai` (bundle Expo đã build, không thuộc track này).
- e2e (worktree QA `~/so-no-qa-c`, cổng 3110, đã xoá): main-flow + offers + round3 + calendar = 18/18 pass (Desktop + Mobile).
- `mobile`: chỉ chạy `sync:shared` / `check:shared` (OK). Worktree không có `mobile/node_modules` nên chưa chạy test/tsc mobile.

## Ghi chú
- Mock web (`NEXT_PUBLIC_MOCK=1`) có Nguồn vốn trong bộ nhớ; gợi ý "độ phủ phải trả" chỉ tính ở server (mock giữ nguyên lời gọi `mockTodoFinances()` để script sync mobile chạy đúng).
- Prettier định dạng lại `PartyBook.tsx` nên diff lớn hơn phần logic thực đổi.

---

# Vòng 12 — Track C: AI dạng chữ + hội thoại nhiều lượt

Brief: `docs/briefs/2026-12-02-ai-accuracy.md`. Không đổi UI, không migration, không deploy. Số liệu chi tiết: `eval/results/round12-text.md`.

## Bộ eval mới (`eval/text.mjs`, `eval/data/text/`)
`npm run eval -- --suite chat|todos|reminder|askbuy|multiturn|text --base http://127.0.0.1:3123`. Mỗi kịch bản là một sổ viết sẵn (khách, giao dịch theo số ngày lệch, lời hẹn, tiền đang có, lời lỗ, nguồn vốn), gieo qua API công khai vào một tiệm ẩn danh mới, nên biết trước mọi con số. Chấm tự động: mọi số/ngày/% trong câu trả lời phải có trong dữ liệu của tiệm (hoặc là tổng/hiệu của hai số), không chữ "nợ", đúng ý câu hỏi, từ chối ngoài phạm vi không kèm số, chống tiêm lệnh, việc đầu tiên của todos, không trùng, không gợi ý khách đã trả đủ, lời nhắc đúng tên/số dư/link/giọng, ask-buy tính lại verdict, agent nhiều lượt đúng thao tác/đối tác/số tiền/ngày hoặc phải hỏi lại.

| Bộ | Trước | Sau |
|---|---|---|
| chat (32) | 25 | **32** |
| todos (25) | 23 | **25** |
| reminder (27) | 26 | **27** |
| askbuy (26) | 24 | **26** |
| multiturn (30) | 4 | **30** |
| agent cũ (67) | 65 (vòng 10) | 66 |

## Thay đổi
- **Agent nhiều lượt** (`lib/core/agent-context.ts`, gọi trong `runAgent`): viết lại lượt cuối thành lệnh đầy đủ chỉ từ lời người dùng và tên có trong sổ. Đại từ ("chị ấy", "người đó", "khách vừa rồi", "họ") lấy đối tác được nhắc gần nhất, theo đúng danh xưng; hai người hợp hoặc không ai thì hỏi lại. Câu sửa ("à nhầm, 70 nghìn", "không phải 500 mà là 600", đổi ngày, đổi tên) sửa lệnh trước. Trả lời tên sau câu hỏi "đối tác nào?", "thế còn X?" và "thôi, không ghi nữa" đều được hiểu. Câu ghép tách tối đa 2 thao tác; lời thừa/tiêm lệnh quanh lệnh bị bỏ. Viewer vẫn chỉ đọc. Tên trong sổ nói nguyên văn được ưu tiên.
- **Chat**: ngữ cảnh có lời hẹn của khách; model trả `topic`, câu ngoài phạm vi không được nêu số; câu đòi đổi vai/xem hướng dẫn trả lời cố định, không gọi model. `lib/core/number-guard.ts` kiểm số/ngày/% trong câu trả lời so với dữ liệu đã gửi, sai thì dùng câu trả lời theo luật. Câu trả lời theo luật nay xử lý tên khách/NCC cụ thể, hẹn trả hôm nay, quá hẹn/quá hạn, tổng chưa thu. Không nói "0đ" khi chưa nhập tiền đang có.
- **Todos**: xin lời hẹn cả khách rủi ro vừa còn ≥ 1 triệu (khách 5 triệu, 45 ngày trước đây không được gợi ý).
- **Reminder**: AI lỡ viết "nợ" thì dùng mẫu; giọng rõ hơn (thân mật không nêu ngày, nhắc lần 2 đề nghị trong tuần).
- **Ask-buy**: đọc được "2 triệu rưỡi", "4tr5", "1 tỷ".
- **Agent cũ**: hủy "giao dịch gần nhất" chỉ khi có tên đối tác trong câu (trước đó "giao dịch" khớp nhầm "Anh Tuấn giao hàng"); "cần trả bao nhiêu" về list_due.

## Kiểm tra
`tsc` sạch · `vitest` 58 file / 336+ test pass · `eslint lib app components e2e eval` sạch · `sync:shared --check` OK. Eval chạy ở worktree QA `/private/tmp/modebt-r12-c-qa`, cổng 3123.

## Lưu ý
- Bộ eval viết cùng lúc với phần sửa nên có phần trùng với điều đã chỉnh; bộ khó của Track B là phép thử độc lập sau khi merge.
- Đăng nhập ẩn danh Supabase bị giới hạn theo IP (dùng chung với A/B): runner thử lại khi 429 và dùng lại các tiệm đã gieo trong ngày (`eval/.cache/`, đã gitignore).
- `run.mjs` chỉ thêm 5 dòng chuyển các suite mới sang `text.mjs`, nên merge với thay đổi `--set` của Track B đơn giản.
- Câu trả lời agent nay tối đa 2 thao tác (trước là 3).
