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

---

# Round 15b — split full read (brief docs/briefs/2026-12-02-ocr-split-read.md)

Still no API keys / network / Supabase / next dev / eval/run.mjs. Numbers are **PROJECTED**.

## What changed (lib/server/ai/vision.ts)
- The full read is two parallel high-detail calls on the same image:
  - **summary** (`document_summary`): docType, handwritten, invoiceNo/series/issueDate, seller+buyer **name & taxCode**,
    subtotal, nonTaxable, vatRate, vatAmount, total, totalInWords (with confidences).
  - **details** (`document_details`): items[] + formNo, paymentMethod, seller/buyer address, phone, bankAccount.
  - Contact fields are NOT dropped: `agent-image.ts` uses MST/address/phone in the entry note and phone for a new party,
    and eval scores them. They are moved off the draft path into the details call (it was summary ≈ 333 vs items ≈ 96
    output tokens; now ≈ 213 vs ≈ 223 on synthetic-011), so they still block the final result but not the first draft.
- **Draft 1** as soon as summary returns (if details have not landed within 150 ms): items empty, contact fields null with
  confidence 0, `pending` = `DETAIL_KEYS` (`items`, `formNo`, `paymentMethod`, `seller.address`…) + money cells to verify.
  **Draft 2** (existing round 15 logic) when both are in and re-reads are still running; then **final**. Verification
  (selective re-read, checkDoc incl. items_sum, voting, solveDigitConfusions, handwritten ≤ 0.55) runs on the merged doc.
- **Fallback**: either split call fails → one combined `document` read with the original prompt (inside the 28 s budget).
- **Env**: `OPENAI_VISION_MODEL` = full/summary/details/locate/book (default unchanged `gpt-6.2-sol`);
  new optional `OPENAI_VISION_FAST_MODEL` = classification + isolated crop reads only (default: same as main model).
  The pro→gpt-5.5 transport fallback applies only to main-model calls.
- **Track A client (lead, please forward)**: `mobile/lib/image-stream.ts` on track-a throws
  `"Phản hồi ảnh bị lặp."` on a second `draft` event (`seenDraft`). Round 15b sends up to 2 drafts; that check must
  be removed so each draft replaces the card. Pending keys now include non-money keys (`items`, `seller.address`…).

## Projected latency (node eval/sim/ocr-latency.mjs --reps 5 --scale 100)
Latency model is now base + output tokens: B = 2.08 s, R = 55.7 output tokens/s (least squares on printed cases;
chars/token 3.5 assumed). old = 8e1d0f0 (before round 15), r15 = a79d7d9, r15b = this branch.


| group | version | recorded p50/p95 | draft p50 | draft p95 | final p50 | final p95 | calls/img | errors |
|---|---|---|---|---|---|---|---|---|
| all | old | 12.4 s / 27.4 s | 12.3 s | 28.0 s | 12.3 s | 28.0 s | 12.7 | 26 |
| all | r15 |  | 9.4 s | 28.0 s | 10.9 s | 28.0 s | 9.5 | 26 |
| all | r15b |  | 6.6 s | 28.0 s | 10.1 s | 28.0 s | 10.6 | 26 |
| printed | old | 9.5 s / 28.5 s | 9.8 s | 17.7 s | 9.8 s | 17.7 s | 2.4 | 3 |
| printed | r15 |  | 9.7 s | 13.6 s | 9.8 s | 17.1 s | 2.3 | 3 |
| printed | r15b |  | 6.4 s | 7.9 s | 6.5 s | 14.5 s | 3.3 | 3 |
| handwritten | old | 13.1 s / 28.5 s | 13.3 s | 28.0 s | 13.3 s | 28.0 s | 16.4 | 18 |
| handwritten | r15 |  | 9.3 s | 28.0 s | 11.6 s | 28.0 s | 11.5 | 18 |
| handwritten | r15b |  | 6.4 s | 28.0 s | 10.6 s | 28.0 s | 12.5 | 18 |
| book | old | 8.3 s / 20.0 s | 10.5 s | 28.0 s | 10.5 s | 28.0 s | 13.0 | 5 |
| book | r15 |  | 9.7 s | 28.0 s | 9.7 s | 28.0 s | 12.4 | 5 |
| book | r15b |  | 9.8 s | 28.0 s | 9.8 s | 28.0 s | 13.8 | 5 |

- p95 = 28 s for groups with handwritten/book cases comes from the stall assumption (6 % of requests, the recorded printed
  tail rate, hit the deadline in every version) — it is not a property of the split.
- r15b costs +1 call per image (two split calls instead of one full read); books also start both split calls before the
  tiny classify routes them (both aborted). Book latency is over-projected in every version (sim 10.5 s vs recorded 8.3 s
  for old), so compare books only relatively.
- Final for handwritten (10.6 s) is bounded by verification after the details call, not by the split.

## What the user should run to verify (NOT run by Track C)
Isolated server from this worktree with real keys, e.g. port 3122, then:
```
node --env-file=.env.local eval/run.mjs --suite ocr --concurrency 4 --base http://127.0.0.1:3122
node --env-file=.env.local eval/run.mjs --suite ocr --set hard --concurrency 4 --base http://127.0.0.1:3122
node --env-file=.env.local eval/run.mjs --suite voice --concurrency 4 --base http://127.0.0.1:3122
```
Optional faster small passes: start the server with `OPENAI_VISION_FAST_MODEL=<model>` and rerun the two ocr commands.
Compare field accuracy and p50/p95 with `eval/results/2026-12-02T05-49-34.251Z-ocr.json` / `…05-55-57.853Z-ocr-hard.json`.
The eval runner measures the plain JSON endpoint (time-to-final); time-to-first-draft needs the NDJSON header.
