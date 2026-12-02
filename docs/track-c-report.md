# Track C report — Round 15 (server OCR + voice latency)

Branch `track-c`. No API keys, no network, no Supabase, no `next dev`, no `eval/run.mjs` were used.
All latency numbers below are **PROJECTED** by `eval/sim/ocr-latency.mjs` (fake vision client,
latency model fitted on the recorded eval runs) — the real eval is still to be run by the user.

## What changed
- **Contract** (`lib/contracts.ts` Round 15): `AgentImageEvent`, `ScanDoc.pending?`, `ProposedAction.draft?`.
- **OCR critical path** (`lib/server/ai/vision.ts`):
  - classify is now a tiny **low-detail** call in parallel with the full (high-detail) read; it only routes book pages
    (full read aborted) and starts handwritten verification early. The full read's own `handwritten` flag is OR-ed with it.
  - handwritten → `locate` starts right after the tiny classify, and **one isolated read per cell starts before the
    full read returns** (it does not depend on it).
  - **Selective re-read** (`planRereads`, documented in code): 2 reads + vote for cells with raw confidence < 0.8 or in a
    failing money check (computed without arithmetic repair); 1 read for other handwritten cells (a disagreeing single
    read gets a tie-breaking second read and the three are voted); 0 for consistent printed cells. 24-cell cap kept.
    Books keep 2 reads + vote per line (no printed arithmetic to cross-check).
  - Crop reads use `detail:"low"` when the enlarged crop fits 512 px (scale ≤3×, no lossy resample), otherwise high.
  - Images with long edge > 2000 px are downscaled (sharp, EXIF-rotated, JPEG q90) for model calls; crops use originals.
  - Kept: `checkDoc`, `solveDigitConfusions`, "giữ bản đọc đầy đủ" fallback, handwritten money ≤ 0.55 ("cần kiểm tra").
- **Progressive endpoint**: `Accept: application/x-ndjson` on `POST /api/ai/agent/image` → `draft` (pending cells, actions
  `draft:true`, ids `draft-N`, never stored) then `final` (saved, new UUIDs). Fast path sends only `final`. Error before the
  first event keeps its HTTP status; after the draft → `{"stage":"error"}`. Without the header: unchanged.
  `confirmAction` rejects stored draft proposals with 409; `saveActions` refuses drafts; draft ids fail UUID validation (400).
- **Voice**: `/api/ai/transcribe` already accepts `audio/webm;codecs=opus` and `audio/mp4` (existing tests). New fast path
  in `runAgent`: `source:"voice"` + `record_entry` whose deterministic proposal is one complete entry (existing party
  resolved, amount > 0, kind) → returned with `usedAi:false`, 0 model calls.

## Projected latency (simulated, `node eval/sim/ocr-latency.mjs --reps 5 --scale 100`)
PROJECTED (simulated, no network) — 81 eval images × 5 reps, old = main, scale 100 ms/s, cell-error 0.08
Fitted latency model: {"fullReadMedian":9.52,"fullReadSamples":18,"oldCropRound":3.52,"cropReadMedian":2.17,"classifyMedian":2.86,"locateMedian":2.13,"bookReadMedian":2.13,"lowDetailFactor":{"classify":0.5,"crop":0.85}}

| group | version | recorded p50/p95 | draft p50 | draft p95 | final p50 | final p95 | calls/img | errors |
|---|---|---|---|---|---|---|---|---|
| all | old | 12.4 s / 27.4 s | 13.1 s | 16.3 s | 13.1 s | 16.3 s | 12.7 | 7 |
| all | new |  | 9.6 s | 11.5 s | 10.7 s | 14.3 s | 9.6 | 7 |
| printed | old | 9.5 s / 28.5 s | 9.9 s | 27.1 s | 9.9 s | 27.1 s | 2.4 | 2 |
| printed | new |  | 9.8 s | 27.1 s | 9.9 s | 27.1 s | 2.3 | 2 |
| handwritten | old | 13.1 s / 28.5 s | 13.7 s | 16.3 s | 13.7 s | 16.3 s | 16.4 | 5 |
| handwritten | new |  | 9.7 s | 11.5 s | 11.6 s | 14.3 s | 11.5 | 5 |
| book | old | 8.3 s / 20.0 s | 9.5 s | 13.0 s | 9.5 s | 13.0 s | 12.4 | 0 |
| book | new |  | 7.5 s | 9.7 s | 7.5 s | 9.7 s | 12.0 | 0 |

Time-to-draft = first result on screen (old has no draft, so = final). Errors = simulated 28 s deadline hits from the
recorded tail of full-read times (same for old/new).

Sensitivity (handwritten, new): no low-detail speed-up (`--low-factor 1`) → final p50 12.2 s; crop error 2 %
(`--cell-error 0.02`) → final p50 11.3 s, 11.2 calls. Draft p50 stays ≈ 9.7 s in every setting.

**Honest read:** the server cannot get below the full read (~9.5 s recorded, printed cases). The 5–8 s target for the
first result needs the full read itself to get faster — Track A's client downscale (smaller upload) is what can move it;
the simulator does not model upload time. Server-side wins: handwritten first result −4 s (13.7 → 9.7), final −2 s,
calls/handwritten image 16.4 → 11.5, books −2 s.

## Tests
`npx vitest run` → 65 files, 399 tests pass (new: `round15-ocr.test.ts` 10, `agent-image-ndjson.test.ts` 4,
`agent-voice-fast.test.ts` 4, +1 in `agent-actions.test.ts`). `tsc --noEmit`, eslint, shared/skills sync checks clean.

## Not done / notes
- Book pages get no draft (the `book_lines` card has no `pending` field in the contract); they send only `final`.
- `gpt-5.5-pro` reasoning effort unchanged for crop reads (unsure the model accepts `low`); default `gpt-6.2-sol` is already `low`.
- Simulator assumptions (classify = 0.3× full read, locate ≈ book read, low-detail factors 0.5/0.85, misread rates) are
  listed at the top of `eval/sim/ocr-latency.mjs`.
