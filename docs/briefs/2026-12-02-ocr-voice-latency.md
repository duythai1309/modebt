# Round 15: cut OCR + voice latency, keep accuracy (2026-12-02)

Goal: OCR p50 from 9–12 s down to about **5–8 s** (first result in front of the user), voice faster, accuracy no worse.
Lead: Claude w17:p1. Workers: **Claude pane w17:pA = Track C (server OCR + simulator)** in `~/so-no-c` (branch track-c); **Codex w17:p2 = Track A (client: image, voice, progressive UI)** in `~/so-no-a` (branch track-a). Each: `git merge --ff-only main` first.

## HARD RULES (both tracks)
- **Never use the user's API keys.** No `next dev` with `.env.local`, no OpenAI calls, no `eval/run.mjs`, no real Supabase, no calls to tomorrow.io.vn. Unset `OPENAI_API_KEY`/`OPENAI_MODEL`/`OPENAI_VISION_MODEL` when running tests. The user will run real evals themselves.
- No deploy, no migrations, do not touch `public/ai`, do not merge to main. Small commits on your branch, then report to the lead.
- Keep every existing accuracy safeguard (isolated crop reads + voting, `checkDoc`, `solveDigitConfusions`, "cần kiểm tra" on handwritten amounts) unless the brief says otherwise.

## Current OCR critical path (lib/server/ai/vision.ts `scanVision`)
classify ‖ extract → (after classify) `locate` cells → await extract → `isolatedReads` for **every** money cell (≤24, multiple reads + vote) → checks. Handwritten = 3 sequential model hops + ~12–14 crop calls (eval: p50 12.5 s, 14 calls/image). Uploads are full-size photos as base64 (3–5 MB from iPhone).

## Shared contract (lead-owned; add to lib/contracts.ts under "Round 15", both tracks code against it)
Progressive image endpoint, backward compatible:
- `POST /api/ai/agent/image` unchanged by default (single JSON AgentResponse).
- If request header `Accept: application/x-ndjson` → response `Content-Type: application/x-ndjson`, one JSON object per line:
  - `{"stage":"draft","response":AgentResponse}` — first full read, sent as soon as extraction + `checkDoc` finish. Document card carries `pending: string[]` (cell keys still being re-read, e.g. `"total"`, `"items.0.amount"`); every ProposedAction in a draft has `draft: true` and MUST NOT be confirmable.
  - `{"stage":"final","response":AgentResponse}` — after verification; same shape, `pending: []`, actions confirmable (new action ids).
  - `{"stage":"error","error":string}` on failure after draft.
  - Fast path (printed + all checks pass, nothing to re-read): send only `final`.
- Types: `ScanDoc` gains optional `pending?: string[]`; `ProposedAction` gains optional `draft?: boolean`; `export type AgentImageEvent = {stage:"draft"|"final";response:AgentResponse} | {stage:"error";error:string}`.
- Voice: `POST /api/ai/transcribe` accepts `audio/webm;codecs=opus` and `audio/mp4` (already m4a on iOS) — check server accepts both; no contract change otherwise.

## Track C — Claude w17:pA (server, ~/so-no-c)
1. **Contract** first (above), commit, tell lead the commit id so Track A can merge it.
2. **Remove the extra hop**: drop the separate classify call; get `type`/`handwritten` from the extraction schema (or a tiny low-detail call in parallel only if needed for `book`). Start `locate` in parallel with extraction (locate likely money cells generically) so crop rereads can start the moment extraction returns.
3. **Selective re-read**: re-read only cells that are low-confidence (<0.8), handwritten-and-involved-in-a-failing-check, or failing `checkDoc` rules; cells already consistent across items_sum/vat_math/total_math/words_match get ONE isolated read (no vote) or none when printed. Keep voting for disagreeing cells. Keep the 24-cell cap. Document the rule in code.
4. **Lower cost per call** where safe: `detail:"low"` / smaller crops for crop reads, `reasoning.effort` "low" for crop reads, keep "high" detail for the full read. Server-side guard: if an uploaded image's long edge > 2000 px, downscale with sharp (already a dep? check; else skip) before base64.
5. **Progressive endpoint** (NDJSON per contract) in `app/api/ai/agent/image/route.ts` + `agent-image.ts`: emit draft after first read, final after verification; confirm endpoint must reject `draft` actions.
6. **Latency simulator** `eval/sim/ocr-latency.mjs` (no network): fake vision client whose per-call latency is sampled from a model fitted on recorded eval data (`eval/results/*ocr*.json`: per-case `ms` + `modelCalls`; derive per-call latency by sequential depth; document the assumption), call types weighted (full read slower than crop read). Run old vs new `scanVision` over all 81 eval images' recorded call patterns (or synthetic fake outputs) → report p50/p95 of time-to-draft and time-to-final, and model calls/image. Clearly label results as **projected**.
7. **Logic regression tests** with fake outputs: same final doc/warnings as before for consistent docs; disagreeing cells still voted; handwritten money still "cần kiểm tra"; draft actions not confirmable; NDJSON shape.
8. **Voice server**: in `lib/server/ai/agent.ts`, when `source === "voice"` and the deterministic path (`resolveTurn` + `agentIntent` + parse) yields a complete single write proposal with all slots (party resolved, amount, kind), return it **without a model call** (`usedAi:false`). Tests for both hit and miss.

## Track A — Codex w17:p2 (client, ~/so-no-a)
1. Wait for / merge Track C's contract commit (lead will forward the id), then code against it.
2. **Downscale before upload** (`mobile/lib/image-upload.ts`, `agent-image.ts` client side): web via canvas/`createImageBitmap`, native via `expo-image-manipulator` (if not installed, check Expo SDK version compatibility; web path is the priority since /ai is a PWA). Long edge 1600 px, JPEG quality 0.82, keep EXIF orientation correct. Unit test the size math; e2e mock check that the uploaded file is ≤ ~600 KB for a 4000×3000 fixture. Measure + report before/after bytes for the 81 eval images (run the resize function in Node/Playwright over `eval/data/ocr/*`), and upload time at 4G (10 Mbps up) as arithmetic.
3. **Legibility proxy** (no API): run macOS Vision OCR (`swift` script with VNRecognizeTextRequest, languages vi/en) on original vs resized eval images; report text recall of resized vs original against eval ground truth strings (amounts, invoice numbers). Script in `eval/sim/legibility.swift` + runner. Label as proxy, not model accuracy.
4. **Progressive UI** (`mobile/ai/*`, `mobile/lib/agent-state*`, `mobile/lib/api.ts`): send `Accept: application/x-ndjson` on web, read the stream (fetch + ReadableStream, fallback to single JSON), render the document card on `draft` with a small "Đang kiểm tra lại…" badge on pending cells and the Xác nhận button disabled ("Đợi kiểm tra xong"), swap to `final`. Mock mode simulates draft at ~1.5 s and final at ~3 s. E2e mock spec.
5. **Voice capture**: record 16 kHz mono opus webm on web (MediaRecorder mimeType check, fallback to default), iOS Safari falls back to mp4. Start upload immediately on stop. Report recorded bytes per second before/after.
6. Persona/wording: "mình/bạn", no "nợ" (except approved labels).

## Report back (each track)
Commits, test counts, simulator/measurement tables (marked projected/proxy), anything not done. The user will run the real eval.
