# Session + chat history across phone and desktop (2026-12-03)

Owner: Codex pane w17:p2. Lead: Claude w17:p1.

## HARD RULES
- Work in a new worktree: `git -C ~/so-no worktree add ~/so-no-session -b fix/session-history merged-track-c` (b3cad39 = what is in production). `npm ci`. Do not touch `~/so-no` (it has uncommitted files), do not merge to main, no deploy.
- **Never use the user's API keys.** No `.env.local`, no real Supabase, no OpenAI, no tomorrow.io.vn calls. Unit tests, `NEXT_PUBLIC_MOCK=1` / `EXPO_PUBLIC_MOCK=1` servers and mock e2e only.
- A Supabase migration may be WRITTEN (supabase/migrations/…) but NOT applied. Say so in the report; the user applies it.
- Vietnamese UI text, "mình/bạn" tone. Small commits on the branch. Report: commits, test counts, what still needs the user (migration, Supabase auth settings).

## Findings (lead review, code-level — reproduce each with a failing test first)

**B1 — Chat history lives only on the device.** `mobile/lib/agent-session.ts` persists turns to AsyncStorage (= localStorage on web) under `agentStorageKey(shop, date)` = `modebt:agent:<shop>:<date>`; `load()` keeps the last 20 turns. Consequences: phone and desktop never see the same conversation; a new browser/PWA install starts empty.
**B2 — History silently disappears every day.** `mobile/lib/agent-state.tsx` `AgentProvider` keys `ScopedAgent` by `${shop}:${userId}:${role}:${date}` and the storage key includes `date`; at midnight (60 s timer / app focus) the conversation is replaced by an empty one.
Fix B1+B2: server-side conversation per shop (+ user): table e.g. `agent_turns(id, shop_id, user_id, turn jsonb, created_at)` with RLS like the other shop tables, routes `GET/POST /api/ai/history` (paged, latest N, e.g. 50), client loads from server on open/focus and appends after each finished turn (drafts/pending OCR stay local, as `persist()` already filters). Keep the local copy as an offline cache keyed by shop only (no date); show a date divider in the UI instead of wiping. Action states (done/cancelled) must come from the server truth (confirmed actions already exist server-side) — do not resurrect a confirmable proposal on the second device after it was confirmed on the first; expired proposals stay "hết hạn".
**B3 — /ai creates its own anonymous account behind the user's back.** `mobile/lib/client.ts` `sharesWebSession()` checks the web cookie ONCE and memoizes the promise forever. If there is no cookie (phone home-screen PWA has separate storage from Safari; other browser; cookie expired) or the check fails once (offline), `mobile/lib/session.ts` `ensureSession()` calls `signInAnonymously()` → a different, empty shop. There is no login in /ai, so a phone can never reach the desktop's ledger. Logging in/out on the web later is not picked up.
Fix: (a) do not memoize a failure/negative; re-check on 401 and on app focus; (b) a network error must NOT fall through to an anonymous sign-in — show "Chưa kết nối được" with retry; (c) add sign-in to /ai (email magic link/OTP, same flow as `components/LoginForm.tsx`, redirect back to /ai) and show which account/shop is active ("Đang dùng sổ: … · email" / "Sổ tạm trên máy này"); (d) if both an AsyncStorage anonymous session and a web cookie exist, prefer the logged-in (non-anonymous) one and tell the user the temporary ledger is separate.
**B4 — Web login abandons the anonymous ledger.** `lib/client/session.ts` / `components/SessionGate.tsx` auto-create an anonymous session; `components/LoginForm.tsx` then calls `signInWithOtp({ shouldCreateUser: true })`, which creates/switches to a different user, so everything entered before login is orphaned (looks like "mất dữ liệu" / different history per device).
Fix: when the current user is anonymous, upgrade it instead (`auth.updateUser({ email })` + verify), keeping the same user id/shop. If the email already belongs to an account, sign into that account and clearly say the temporary ledger is not merged (no silent data move). Unit-test the branch selection with a fake auth client.

## Tests to add
Fake-auth unit tests for B3/B4 branch logic; AgentSession tests for server history load/append/merge with the local cache, no date wipe, confirmed-elsewhere action not confirmable; route tests for /api/ai/history (auth required, shop-scoped, paging); mock e2e (`e2e-ai`): two browser contexts on the same mock shop see the same history; reload after midnight (mock clock) keeps history.
Run: `npx tsc --noEmit`, `npx vitest run` (unset OPENAI_* env), mobile tests, `npm run check:shared`, mock e2e-ai.
