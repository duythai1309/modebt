# Modebt AI evaluation

Run a real dev server from an isolated worktree on port 3109 with Supabase and OpenAI configured. Run npm run eval -- --suite all, or select ocr, voice, agent. Override the URL with --base http://127.0.0.1:3109.

The runner creates fresh anonymous sessions, seeds their demo ledger, and creates a viewer invitation for the viewer case. Actions are proposed only. It never applies migrations.

OCR unwraps DocField.value, normalizes case/accents/whitespace, compares numbers exactly, and pairs items by index and count. The optional match map supports contains for selected text. Failed requests count as failed cases and are reported separately. Voice WER removes punctuation and lowercases. CER removes accents and whitespace. Field accuracy uses the real agent response.

Output is an ISO-named JSON result and latest.md with field accuracy, whole-case pass rate, checks rate, latency p50/p95, and model call counts. Latency includes reading the JSON body. Unknown call counts are reported explicitly.
