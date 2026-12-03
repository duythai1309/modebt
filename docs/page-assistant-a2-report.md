# Trợ lý nổi — vòng 2, Track A

Worktree `~/so-no-page-a2`, nhánh `page-a2`, nền `aed2ae1`. Đã cài `npm ci` trực tiếp, không symlink `node_modules`.

## Đã sửa

- `lib/server/ai/page-insights.ts`: tính số liệu từ ledger đúng shop: tổng phải thu/phải trả, chênh lệch, quá hạn thu và tỷ lệ, số tiền/tỷ trọng 3 nhóm aging, lời lỗ tháng hiện tại và biến động so với tháng trước khi đã có dữ liệu. Không chia giả số tháng thành số ngày; mẫu so sánh nói rõ dùng tổng tháng đã nhập. Không chia cho 0 hoặc đoán kỳ thiếu.
- `lib/server/ai/agent.ts`: đưa số phái sinh vào prompt và `outputs` để `verifiedWording` có bằng chứng. Không nới guard tiền chung. Tỷ lệ trong câu giải thích phải khớp tỷ lệ do code tính hoặc bản làm tròn nguyên; ví dụ số đúng 25% thì 26% vẫn bị gạt. Nếu model bị gạt hoặc trả câu chung, dùng mẫu giải thích có số thật và bước nên làm tiếp; `usedAi=false` cho mẫu này. Câu hỏi giải thích chỉ có công cụ đọc, không tạo đề xuất ghi từ nội dung cửa sổ.
- Selection có tiền và nhãn chỉ số được đối chiếu với sổ: khớp thì giải thích; khác thì nói rõ số hiện tại và giải thích bằng code, không gọi model/không lặp lại số sai thành dữ kiện. Chưa nhận ra nhãn thì nói rõ chưa xác định được chỉ số và đưa số liệu sổ để đối chiếu.
- `lib/server/ai/page-context.ts`: gửi `window.viewport/dialog/focus` trong khối JSON dữ liệu không đáng tin, cùng luật chống injection, bỏ control/bidi, cắt lần lượt 1600/1200/200 ký tự. Window có thể giúp nhận diện nhãn chỉ số; tiền trong đó không được đưa vào nguồn kiểm chứng.
- Suggestions ưu tiên bước tiếp theo sau câu giải thích, bỏ câu trùng người dùng vừa hỏi và bỏ trùng lẫn nhau theo `normalizeVi`, không phân biệt dấu/case/dấu câu. Luồng `/ai` không gửi pageContext giữ hành vi cũ.

## Kiểm tra

Theo bổ sung của lead, chỉ thêm **5 testcase** (gộp kiểm tra cùng điểm); không thêm biến thể hàng loạt.

- Unit liên quan: `page-insights.test.ts`, `page-context.test.ts`, `agent-answer.test.ts`: **60/60 đạt**. Bao gồm số phái sinh, thiếu dữ liệu/chia 0, câu đúng/sai %, fallback thay câu chung, selection đúng/khác, window injection/schema và suggestions không lặp.
- Chỉ chạy một file E2E: `e2e/page-assistant.spec.ts --trace off`, mock cổng **3180**: **12/12 đạt** (desktop và mobile, không retry).
- `npx tsc --noEmit -p .`: đạt. `npx eslint .`: **0 lỗi, 7 cảnh báo có sẵn** trong `eval/sim/client-image-bytes.mjs` và `lib/server/ai/agent-answer.test.ts`, không có cảnh báo mới.

Không dùng OpenAI key/Supabase thật, không `.env.local`, không sửa contract, widget UI hoặc mobile. Không migration, merge hoặc deploy. Chưa kiểm tra model thật; lead kiểm tra sau khi gộp Track B. Phần thu thập window, summary chi tiết và header mobile thuộc Track B.
