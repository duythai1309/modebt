# Round 12 · Track C — text AI + multi-turn eval

2026-12-02 · dev server :3123 (QA worktree) · OpenAI model from `.env.local` · scripted ledgers in `eval/data/text/`.
Before = `main` cbb7eb6, after = `track-c`. The same grader scored both (the chat and reminder baselines were re-run after two grader bugs were fixed).

| Suite | Cases | Before | After | Main fixes |
|---|---|---|---|---|
| chat | 32 | 25/32 (93.0% checks) | **32/32** (100%) | customer promises in context, off-topic refusal without figures, number guard, richer rule-based fallback |
| todos | 25 | 23/25 (98.8%) | **25/25** (100%) | "xin lời hẹn" also for medium-risk customers owing ≥ 1 million |
| reminder | 27 | 26/27 (99.6%) | **27/27** (100%) | AI text containing "nợ" falls back to the template; clearer tone rules |
| askbuy | 26 | 24/26 (98.1%) | **26/26** (100%) | amounts like "2 triệu rưỡi", "1 tỷ" |
| multiturn (agent) | 30 | 4/30 (52.8%) | **30/30** (100%) | resolveTurn: pronouns, corrections, slot answers, follow-ups, cancel, compound (≤ 2 actions) |
| agent (old, single-turn) | 67 | 65/67 (round 10) | 66/67 | void no longer fuzzy-matches "giao dịch"; "cần trả bao nhiêu" → list_due |

Latency p95 after: chat 6.0 s, todos 8.6 s (time to the first todo list), reminder 3.1 s, askbuy 6.4 s, multiturn 4.2 s.

Remaining in the old agent suite: agent-2-14 ("số dư của Quán cà phê Góc Phố"): the model sometimes picks find_party instead of get_party, which returns the same party card.

Caution: these suites were written in this round together with the fixes, so they overlap with what was tuned. Track B's hard sets (`agent-hard` with `history`) are the independent check after merge.
