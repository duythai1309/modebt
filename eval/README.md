# Modebt AI evaluation

Run a real dev server from an isolated worktree on port 3109 with Supabase and OpenAI configured. Run npm run eval -- --suite all, or select ocr, voice, agent. Override the URL with --base http://127.0.0.1:3109.

The runner creates fresh anonymous sessions, seeds their demo ledger, and creates a viewer invitation for the viewer case. Actions are proposed only. It never applies migrations.

OCR unwraps DocField.value, normalizes case/accents/whitespace, compares numbers exactly, and pairs items by index and count. The optional match map supports contains for selected text. Failed requests count as failed cases and are reported separately. Voice WER removes punctuation and lowercases. CER removes accents and whitespace. Field accuracy uses the real agent response.

Output is an ISO-named JSON result and latest.md with field accuracy, whole-case pass rate, checks rate, latency p50/p95, and model call counts. Latency includes reading the JSON body. Unknown call counts are reported explicitly.

## Hard sets (round 12)

Use an isolated server at port 3122 pinned to the baseline revision. Run `node --env-file=.env.local eval/run.mjs --suite ocr --set hard --concurrency 4 --base http://127.0.0.1:3122`; repeat for voice/agent, or use suite all. `--set ocr-hard` is equivalent for suite ocr. Existing commands without --set continue to use the original datasets. Set names cannot contain paths.

`history` is sent before the final user message for both text and voice. Relative date tokens are substituted recursively in history and expectations. Compound cases score all ordered actions; ambiguous-party cases must ask or leave at least two candidates unresolved. Results include set/tags and set-specific filenames so hard results do not overwrite the original JSON artifacts. Read `data/HARD.md` for reproducibility and dataset limits.

## Text AI and multi-turn suites (round 12)

`npm run eval -- --suite chat|todos|reminder|askbuy|multiturn|text --base http://127.0.0.1:3123 --concurrency 4` (`text` runs all five). Each scenario in `eval/data/text/scenarios.json` is a scripted ledger (parties, entries with day offsets, promises, cash, profit, capital) seeded through the public API into a fresh anonymous shop, so every expected amount is known. Todos cases are chains of operations on one shop (`todos.json`); each step waits for the AI rewrite (the route rewrites at most once a minute per shop), so the suite takes about 7 minutes.

Grading is automatic (`eval/text-scoring.mjs`): every amount, date and percent in an answer must be backed by the shop's read models or the scripted ledger (or a sum/difference of two amounts); no "nợ"; keyword and expected-amount checks; refusals must not state figures; todo first item, includes/absent parties and no duplicates; reminder name, balance, link, tone and politeness; ask-buy verdict and suggested amount recomputed from cash, 7-day payables and receivables; multi-turn actions (kind, resolved party, amount, entry kind, date) or a clarifying question. Results go to `results/<time>-<suite>.json` and `results/latest-text.md`.
