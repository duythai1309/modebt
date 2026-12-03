# OCR model comparison via Codex CLI (NO API key): gpt-6.2-sol vs gpt-6-luna (2026-12-02)

Owner: Codex pane w17:p2. Lead: Claude w17:p1.

## HARD RULE
**Never use the user's OpenAI API key.** Do not copy `.env.local`, do not set `OPENAI_API_KEY`, run every command with `env -u OPENAI_API_KEY`. No dev server, no Supabase, no `eval/run.mjs`, no deploy, no commits to main. All model calls go through `codex exec` (logged in with ChatGPT — verified: `codex login status` → "Logged in using ChatGPT").

## Goal
Accuracy comparison of the real OCR pipeline (`scanVision` in `lib/server/ai/vision.ts`) with the vision model `gpt-6.2-sol` vs `gpt-6-luna`. Money amounts matter most. Latency through Codex CLI is NOT comparable to the API — record it but label it "qua Codex CLI, không so với API".

## Setup
Worktree `~/so-no-eval` already exists at main 197ad89 (npm ci done, `.env.local` removed — keep it removed).

## Adapter
Write `eval/sim/codex-responses.mjs|ts` that implements `responses.create(params)` for `scanVision`:
- image: `params.input[0].content[0].image_url` is a data URL → write to a temp file, pass with `-i`.
- schema: `params.text.format.schema` (from `zodTextFormat`) → temp file for `--output-schema`.
- prompt: `params.instructions` (+ "Chỉ trả JSON đúng schema.").
- run: `env -u OPENAI_API_KEY codex exec -m <params.model> -c model_reasoning_effort=low --ephemeral --skip-git-repo-check -s read-only -i <img> --output-schema <schema> -o <out> "<prompt>" </dev/null` (stdin MUST be closed or it hangs). Return `{ output_text: <out file content>, output: [] }`. Honour `AbortSignal` (kill the child). `detail` low/high cannot be passed — note it.
- Then call `scanVision(file, shop, [], { client: { responses: { create } }, model: M, fastModel: undefined }, { onDraft })`.
- Smoke test first on `eval/data/ocr/synthetic-001.jpg` (expected total 74500) for both models before the full run.

## Run
For each image in `eval/data/ocr` (41) and `eval/data/ocr-hard` (40), for M in `gpt-6.2-sol`, `gpt-6-luna`. Concurrency 3 child `codex exec` processes. Shop name: from the case json if present, else `expect.buyer.name`. If Codex usage limits hit, stop cleanly and report partial results (do not switch to the API).

## Scoring
Reuse `compare()` from `eval/scoring.mjs` with the same field selection/modes as the OCR part of `eval/run.mjs`.

## Report → `~/so-no-eval/eval/results/2026-12-02-ocr-models-codex.md` (print the path)
Per model, overall and split printed / handwritten / book and by set: whole-case pass rate, field accuracy, **money fields separately** (total, subtotal, vatAmount, items[].amount, book line amounts), model calls mean, codex-CLI latency (labelled). List every case where one model is right and the other wrong (field + both values). One-paragraph recommendation. Do not change product code.
