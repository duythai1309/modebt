# Round 15b — split the full OCR read so the first result lands in ~5–7 s

Owner: Claude pane w17:pA (Track C, ~/so-no-c, branch track-c). Same HARD RULES as round 15 (no API keys, unset OPENAI_*, no next dev/.env.local, no eval/run.mjs, no Supabase, no deploy/migration/public/ai, no merge to main).

Why: your simulator shows draft p50 ≈ 9.7 s because one high-detail full read (~9.5 s, mostly output generation of a long JSON with confidences) is on the critical path. Client downscale only saves upload; the API tiles to the same size.

Do:
1. Split the full read into 2 parallel calls on the same image:
   - **Summary call** (small schema): docType, handwritten, invoiceNo/series/date, seller+buyer name & taxCode only, subtotal, nonTaxable, vatRate, vatAmount, total, totalInWords — with confidences.
   - **Items call**: items[] (name, unit, qty, unitPrice, amount, note) with confidences.
   Address/phone/bank fields: drop from the hot path (not used by the ledger UI) or move to a third low-priority call that never blocks draft/final; confirm with `grep` that nothing in UI/agent needs them, otherwise keep them in the summary call.
2. Emit the **draft as soon as the summary call returns** (items card shows "Đang đọc dòng hàng…" via `pending` containing `"items"`), then a draft/final update when items arrive; verification (selective re-read, checkDoc incl. items_sum) runs when both are in. Keep the contract: extra `draft` events are allowed (client replaces the card on each event) — check Track A's client handles multiple drafts (mobile/lib/image-stream.ts on track-a); if not, note it for the lead.
3. Keep accuracy safeguards: all existing checks, voting, handwritten "cần kiểm tra", fallback to a single combined read if either split call fails (within the 28 s budget).
4. Update `eval/sim/ocr-latency.mjs`: model call latency as base + per-output-token cost (estimate output tokens from schema/field counts of the eval ground truth; document assumptions), and report time-to-first-draft / time-to-final for old, round15, round15b. Label PROJECTED.
5. Tests with fake clients: merge of split outputs equals the old combined doc for the same values; one split call failing → fallback; pending/draft sequence; NDJSON multiple drafts.
6. Make the vision model per pass configurable via env (`OPENAI_VISION_MODEL` for full/summary, `OPENAI_VISION_FAST_MODEL` optional for crops/classify), default unchanged, documented in the report — the user will try faster models in their own eval.

Report: commits, tests, projected table, what the user should run to verify (exact `eval/run.mjs` commands) — but do NOT run them.
