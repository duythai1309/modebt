# Sổ Nợ webapp — Implementation Plan

> **For agentic workers:** two Codex agents run this plan in parallel, one per track, each in its own git worktree. Do only the tasks of your track. Steps use checkbox (`- [ ]`) syntax; tick them in your own copy as you go. TDD: write the test, see it fail, implement, see it pass, commit.

**Goal:** A mobile-first webapp where a Vietnamese shop owner records customer credit in seconds (also by voice), sends polite reminders with a shared statement link + VietQR, and sees which customers are risky.

**Architecture:** Next.js 16 App Router + Supabase (Postgres, Auth, RLS). Pure business logic lives in `lib/core` (no I/O, unit-tested). Route handlers in `app/api` call `lib/server`. The UI only talks to the API through `lib/client/api.ts`, which has a mock mode so the UI track does not wait for the backend. AI (OpenAI) only parses text and writes sentences; code computes every number and has a non-AI fallback.

**Tech Stack:** Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript, Tailwind 4, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), zod 4, `openai` 7, `qrcode`, Vitest 5, Playwright.

**Spec:** `docs/specs/2026-11-28-so-no-design.md` (read it first). **Contract:** `lib/contracts.ts` (types, zod schemas, endpoint list).

## Global Constraints

- Next.js 16 differs from your training data: read the relevant guide in `node_modules/next/dist/docs/` before writing routing, proxy/middleware, route handlers, or server components (e.g. dynamic `params` are a Promise; `middleware.ts` is now `proxy.ts`).
- Money is an integer number of VND everywhere (DB `bigint`, TS `number`). Never floats for money. Display with `formatVnd` from `lib/core/format.ts`.
- All UI text is Vietnamese. Body text ≥ 16px, tap targets ≥ 44px, must work at 360px width.
- Never hard-delete entries. Corrections = void + new entry.
- Never send a customer's phone number to OpenAI. Never log AI prompt/response content.
- `lib/contracts.ts` is owned by the lead. If you need a change, stop and write the proposed diff in your final report instead of editing it.
- Track ownership (do not edit the other track's files):
  - **Track A (backend):** `lib/core/**` (except `format.ts`), `lib/server/**`, `app/api/**`, `supabase/**`, `scripts/**`, `proxy.ts`.
  - **Track B (UI):** every other file under `app/**`, `components/**`, `lib/client/**`, `e2e/**`, `playwright.config.ts`, `app/globals.css`.
- Dev ports: Track A `3102`, Track B `3101`, lead/integration `3100`. Do not run anything on port 3000.
- Commit after each task with a conventional message (`feat:`, `test:`, `fix:`), only your own files.
- Env vars: see `.env.example`. If `OPENAI_API_KEY` or `OPENAI_MODEL` is empty, AI features must fall back silently (`usedAi: false`).

---

# Track A — backend and logic (Codex pane "so-no-api", worktree `~/so-no-a`, branch `track-a`)

### Task A1: Vietnamese text and amount helpers

**Files:**
- Create: `lib/core/vi.ts`
- Test: `lib/core/vi.test.ts`

**Interfaces:**
- Produces:
  - `normalizeVi(s: string): string` — lowercase, strip diacritics (đ→d), collapse spaces, trim.
  - `stripHonorific(s: string): string` — removes a leading `anh|chị|chi|cô|co|chú|chu|bác|bac|em|ông|ong|bà|ba|dì|di|cậu|cau|mợ|mo` word.
  - `matchCustomer<T extends {id: string; name: string}>(query: string, customers: T[], limit = 3): T[]` — best first; exact normalized match > honorific-stripped exact > startsWith > includes > shared-token count; ties by shorter name.
  - `parseAmountVi(text: string): number | null` — first money amount in the text.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { matchCustomer, normalizeVi, parseAmountVi, stripHonorific } from "./vi";

describe("normalizeVi", () => {
  it("strips diacritics and đ", () => expect(normalizeVi("  Chị  Lan Đỗ ")).toBe("chi lan do"));
});

describe("stripHonorific", () => {
  it("removes leading kinship word", () => expect(stripHonorific("chị Lan")).toBe("Lan"));
  it("keeps names without honorific", () => expect(stripHonorific("Lan")).toBe("Lan"));
});

describe("matchCustomer", () => {
  const cs = [
    { id: "1", name: "Chị Lan" },
    { id: "2", name: "Lan Anh" },
    { id: "3", name: "Anh Tuấn" },
  ];
  it("prefers exact normalized match", () => expect(matchCustomer("chi lan", cs)[0].id).toBe("1"));
  it("matches without honorific", () => expect(matchCustomer("Tuấn", cs)[0].id).toBe("3"));
  it("returns [] for no overlap", () => expect(matchCustomer("Hùng", cs)).toEqual([]));
});

describe("parseAmountVi", () => {
  it.each([
    ["85k", 85_000],
    ["nợ 85 nghìn", 85_000],
    ["85 ngàn", 85_000],
    ["1 triệu 2", 1_200_000],
    ["1tr2", 1_200_000],
    ["1,5 triệu", 1_500_000],
    ["2 triệu", 2_000_000],
    ["50.000", 50_000],
    ["50000đ", 50_000],
    ["trả 120k rồi", 120_000],
  ])("%s -> %d", (text, v) => expect(parseAmountVi(text)).toBe(v));
  it("returns null without an amount", () => expect(parseAmountVi("chị Lan lấy mì")).toBeNull());
});
```

- [ ] **Step 2:** `npx vitest run lib/core/vi.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Implement `lib/core/vi.ts`. Use `s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d")`. For amounts, run regexes on the normalized text in this order: `(\d+(?:[.,]\d+)?)\s*(tr|trieu)\s*(\d{1,3})?` (millions, optional trailing hundreds-of-thousands digit like "1tr2" → 1.2M, "1 trieu 250" → 1.25M), `(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan)\b` (thousands), then plain `\d{1,3}(?:\.\d{3})+|\d{4,}` followed by optional `d|dong`. Comma/period inside "1,5" is a decimal only before a unit.
- [ ] **Step 4:** `npx vitest run lib/core/vi.test.ts` → PASS.
- [ ] **Step 5:** `git add lib/core/vi.ts lib/core/vi.test.ts && git commit -m "feat: Vietnamese name matching and amount parsing"`

### Task A2: Ledger math (balance, aging, risk)

**Files:**
- Create: `lib/core/ledger.ts`
- Test: `lib/core/ledger.test.ts`

**Interfaces:**
- Consumes: `Entry`, `Promise_`, `Aging`, `Risk`, `RiskReason` from `@/lib/contracts`.
- Produces:
  - `type LedgerEntry = Pick<Entry, "kind" | "amount" | "occurredAt" | "voidedAt">`
  - `balance(entries: LedgerEntry[]): number` — sum(credit) − sum(payment), ignoring voided.
  - `unpaidCredits(entries: LedgerEntry[]): { occurredAt: string; remaining: number }[]` — FIFO: payments pay off the oldest credits first.
  - `aging(entries: LedgerEntry[], now: Date): Aging` — remaining amounts bucketed by age in whole days: 0–7, 8–30, 31+.
  - `oldestUnpaidAt(entries): string | null`, `lastPaymentAt(entries): string | null`
  - `riskScore(input: { entries: LedgerEntry[]; promises: Pick<Promise_, "status">[]; now: Date }): Omit<Risk, "explanation">`
  - `explainRisk(reasons: RiskReason[], name: string): string` — template sentence (the AI may rewrite it later).
- Risk rules (balance ≤ 0 → `{score: 0, level: "low", reasons: []}`):
  - `overdue_days` = days since oldest unpaid credit: >30 → +40, >14 → +25, >7 → +10.
  - `missed_promises` = count of status "missed": +15 each, max +30.
  - `balance_growing`: for each of the last 3 windows of 7 days ending at `now`, credits > payments → +20 (value = 3).
  - `no_payment_days` = days since last payment (or since first credit if never paid): >30 → +10.
  - score capped at 100; level: <40 low, <70 medium, else high. Only add a reason when it adds points.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { aging, balance, explainRisk, riskScore, unpaidCredits } from "./ledger";

const now = new Date("2026-11-28T10:00:00+07:00");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const credit = (amount: number, d: number, voided = false) => ({ kind: "credit" as const, amount, occurredAt: daysAgo(d), voidedAt: voided ? daysAgo(0) : null });
const payment = (amount: number, d: number) => ({ kind: "payment" as const, amount, occurredAt: daysAgo(d), voidedAt: null });

describe("balance", () => {
  it("ignores voided entries", () => expect(balance([credit(100_000, 3), credit(50_000, 2, true), payment(30_000, 1)])).toBe(70_000));
});

describe("unpaidCredits / aging (FIFO)", () => {
  const es = [credit(100_000, 40), credit(50_000, 10), credit(20_000, 2), payment(120_000, 1)];
  it("pays oldest first", () =>
    expect(unpaidCredits(es)).toEqual([
      { occurredAt: daysAgo(10), remaining: 30_000 },
      { occurredAt: daysAgo(2), remaining: 20_000 },
    ]));
  it("buckets remaining by age", () => expect(aging(es, now)).toEqual({ d0_7: 20_000, d8_30: 30_000, d31plus: 0 }));
});

describe("riskScore", () => {
  it("is zero when nothing is owed", () =>
    expect(riskScore({ entries: [credit(10_000, 50), payment(10_000, 1)], promises: [], now })).toEqual({ score: 0, level: "low", reasons: [] }));
  it("adds overdue, missed promises, growth and no payment", () => {
    const r = riskScore({
      entries: [credit(100_000, 45), credit(50_000, 20), credit(40_000, 12), credit(30_000, 5)],
      promises: [{ status: "missed" }, { status: "missed" }, { status: "kept" }],
      now,
    });
    expect(r.reasons.map((x) => x.code).sort()).toEqual(["balance_growing", "missed_promises", "no_payment_days", "overdue_days"]);
    expect(r.score).toBe(100);
    expect(r.level).toBe("high");
  });
  it("medium example: 20 days overdue + 1 missed", () => {
    const r = riskScore({ entries: [credit(80_000, 20), payment(10_000, 3)], promises: [{ status: "missed" }], now });
    expect(r.score).toBe(40);
    expect(r.level).toBe("medium");
  });
});

describe("explainRisk", () => {
  it("writes a Vietnamese sentence with the numbers", () =>
    expect(explainRisk([{ code: "overdue_days", value: 45 }, { code: "missed_promises", value: 2 }], "Anh Tuấn")).toBe(
      "Anh Tuấn có khoản nợ đã 45 ngày, lỡ hẹn trả 2 lần.",
    ));
  it("handles no reasons", () => expect(explainRisk([], "Chị Lan")).toBe("Chị Lan chưa có dấu hiệu rủi ro."));
});
```

- [ ] **Step 2:** `npx vitest run lib/core/ledger.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Day count = `Math.floor((now - t) / 86_400_000)`. `explainRisk` phrases: overdue_days → `có khoản nợ đã {v} ngày`, missed_promises → `lỡ hẹn trả {v} lần`, balance_growing → `nợ tăng {v} tuần liền`, no_payment_days → `{v} ngày chưa trả đồng nào`; join with ", ", prefix `{name} `, end with ".".
- [ ] **Step 4:** run → PASS.
- [ ] **Step 5:** commit `feat: ledger balance, FIFO aging and risk score`.

### Task A3: VietQR payload

**Files:**
- Create: `lib/core/vietqr.ts`
- Test: `lib/core/vietqr.test.ts`

**Interfaces:**
- Produces: `crc16(s: string): string` (CRC-16/CCITT-FALSE, poly 0x1021, init 0xFFFF, 4 upper-hex chars); `vietqrPayload(i: { bin: string; account: string; amount?: number; memo?: string }): string`; `BANKS: { bin: string; short: string; name: string }[]` (at least: Vietcombank 970436, VietinBank 970415, BIDV 970418, Agribank 970405, MB 970422, Techcombank 970407, ACB 970416, VPBank 970432, TPBank 970423, Sacombank 970403, VIB 970441, HDBank 970437).
- Format (EMVCo TLV, each field = 2-digit id + 2-digit length + value): `00`="01"; `01`="12" if amount else "11"; `38` = [`00`="A000000727", `01` = [`00`=bin, `01`=account], `02`="QRIBFTTA"]; `53`="704"; `54`=amount (if any); `58`="VN"; `62` = [`08`=memo] (if memo); then `6304` + crc16 of everything before including "6304". Memo: `normalizeVi`, uppercase, keep `[A-Z0-9 ]`, max 25 chars.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from "vitest";
import { crc16, vietqrPayload } from "./vietqr";

describe("crc16", () => {
  it("matches the CCITT-FALSE check value", () => expect(crc16("123456789")).toBe("29B1"));
});

describe("vietqrPayload", () => {
  const p = vietqrPayload({ bin: "970422", account: "0123456789", amount: 85_000, memo: "Trả nợ chị Lan" });
  it("is dynamic with amount", () => expect(p.startsWith("000201010212")).toBe(true));
  it("has the NAPAS merchant block", () => expect(p).toContain("38540010A00000072701240006970422011001234567890208QRIBFTTA"));
  it("has currency, amount, country", () => {
    expect(p).toContain("5303704");
    expect(p).toContain("540585000");
    expect(p).toContain("5802VN");
  });
  it("has an ascii memo", () => expect(p).toContain("62180814TRA NO CHI LAN"));
  it("ends with a valid CRC", () => expect(p.slice(-4)).toBe(crc16(p.slice(0, -4))));
  it("is static without amount", () => expect(vietqrPayload({ bin: "970422", account: "0123456789" }).startsWith("000201010211")).toBe(true));
});
```

- [ ] **Step 2:** run → FAIL. **Step 3:** implement (import `normalizeVi` from `./vi`). **Step 4:** run → PASS. **Step 5:** commit `feat: VietQR EMVCo payload`.

### Task A4: Database schema and RLS

**Files:**
- Create: `supabase/migrations/20261128000001_init.sql`
- Create: `supabase/tests/rls.sql` (manual check script, see Step 3)

- [ ] **Step 1: Write the migration**

```sql
create extension if not exists pgcrypto;

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'Tiệm của tôi',
  bank_bin text check (bank_bin ~ '^\d{6}$'),
  bank_account text,
  bank_account_name text,
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  name_search text not null,
  phone text check (phone ~ '^0\d{9}$'),
  note text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.customers (shop_id, name_search);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  kind text not null check (kind in ('credit','payment')),
  amount bigint not null check (amount > 0),
  items jsonb not null default '[]',
  note text,
  occurred_at timestamptz not null default now(),
  source text not null default 'manual' check (source in ('manual','voice')),
  created_by uuid references auth.users(id),
  voided_at timestamptz,
  void_reason text,
  replaces_entry_id uuid references public.entries(id),
  created_at timestamptz not null default now()
);
create index on public.entries (shop_id, customer_id, occurred_at);

create table public.promises (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  amount bigint not null check (amount > 0),
  due_date date not null,
  status text not null default 'open' check (status in ('open','kept','missed')),
  created_at timestamptz not null default now()
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  tone text not null check (tone in ('gentle','clear','firm')),
  channel text not null check (channel in ('zalo','sms','copy')),
  message text not null,
  balance_at_send bigint not null,
  created_at timestamptz not null default now()
);

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  token text not null unique check (length(token) >= 24),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Entries are append-only for clients: only voiding is allowed.
create or replace function public.entries_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'entries cannot be deleted'; end if;
  if (new.kind, new.amount, new.items, new.customer_id, new.occurred_at) is distinct from
     (old.kind, old.amount, old.items, old.customer_id, old.occurred_at) then
    raise exception 'entries are immutable; void and re-create instead';
  end if;
  return new;
end $$;
create trigger entries_guard before update or delete on public.entries for each row execute function public.entries_guard();

create or replace function public.owns_shop(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shops where id = sid and owner_id = auth.uid())
$$;

alter table public.shops enable row level security;
alter table public.customers enable row level security;
alter table public.entries enable row level security;
alter table public.promises enable row level security;
alter table public.reminders enable row level security;
alter table public.share_links enable row level security;

create policy shops_owner on public.shops for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy customers_owner on public.customers for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy entries_owner on public.entries for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy promises_owner on public.promises for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy reminders_owner on public.reminders for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
create policy share_links_owner on public.share_links for all to authenticated
  using (public.owns_shop(shop_id)) with check (public.owns_shop(shop_id));
-- Public statements are served by the server with the service role; anon gets no policy.
```

- [ ] **Step 2:** Do NOT apply it yourself; the lead applies migrations to Supabase. Commit `feat: database schema with RLS`.
- [ ] **Step 3:** Write `supabase/tests/rls.sql`: inside a transaction, insert two users into `auth.users`, a shop each, then `set local role authenticated; set local request.jwt.claims = '{"sub":"<user A id>"}';` and `select count(*) from public.customers` must only see A's rows; an `insert` into B's shop must fail; `delete from public.entries` must fail. End with `rollback`. Commit `test: RLS check script`.

### Task A5: Supabase clients, auth, row mapping

**Files:**
- Create: `lib/server/supabase.ts`, `lib/server/auth.ts`, `lib/server/rows.ts`, `lib/server/http.ts`, `proxy.ts`
- Test: `lib/server/rows.test.ts`

**Interfaces:**
- Produces:
  - `createClient(): Promise<SupabaseClient>` — server client bound to request cookies (`@supabase/ssr` `createServerClient`, `cookies()` from `next/headers`).
  - `createAdminClient(): SupabaseClient` — service-role client, server only (`import "server-only"` is fine if available; otherwise throw when `typeof window !== "undefined"`).
  - `requireShop(): Promise<{ supabase: SupabaseClient; userId: string; shop: Shop }>` — throws `HttpError(401)` if no user; creates the shop row on first call.
  - `class HttpError extends Error { status: number }`; `route(handler)` wrapper that turns `HttpError` / `ZodError` into `{ error }` JSON with 401/400/404, other errors → 500 with a generic message.
  - `toShop(row)`, `toCustomer(row)`, `toEntry(row)`, `toPromise(row)` — snake_case rows → contract types; `bigint` strings → `number`.
  - `proxy.ts` — refreshes the Supabase session (follow the `@supabase/ssr` Next.js guide and `node_modules/next/dist/docs` for `proxy.ts`); redirects unauthenticated page requests to `/login`, except `/login`, `/s/*`, `/api/statement/*`, `/_next/*`, static files.
- [ ] Step 1: tests for `toEntry` (string amount "85000" → 85000, items default `[]`), `toCustomer`. Step 2: fail. Step 3: implement all files. Step 4: pass + `npx tsc --noEmit`. Step 5: commit `feat: supabase clients, auth guard, row mapping`.

### Task A6: CRUD API routes

**Files:**
- Create: `app/api/shop/route.ts`, `app/api/customers/route.ts`, `app/api/customers/[id]/route.ts`, `app/api/entries/route.ts`, `app/api/entries/[id]/void/route.ts`, `app/api/promises/route.ts`, `app/api/share-links/route.ts`, `app/api/share-links/[token]/route.ts`, `app/api/reminders/route.ts`, `app/api/reports/route.ts`
- Create: `lib/server/summaries.ts` (+ `lib/server/summaries.test.ts`)

**Interfaces:**
- Consumes: A1–A5, `lib/contracts.ts` (exact paths, bodies and responses are listed at the bottom of that file).
- Produces: `buildSummaries(customers: Customer[], entries: LedgerEntry & {customerId}[], promises: (Pick<Promise_,"status"|"customerId">)[], now: Date): CustomerSummary[]` — pure; `sortSummaries(list, "balance" | "overdue" | "risk")`.
- Rules:
  - Validate every body with the contract zod schema (`.parse`).
  - `customers.name_search = normalizeVi(stripHonorific(name)) + " " + normalizeVi(name)`.
  - `GET /api/customers?q=` filters with `matchCustomer` semantics (normalized includes) and excludes archived.
  - `POST /api/entries/:id/void` sets `voided_at`, `void_reason`; if `replacement` is given, inserts it with `replaces_entry_id = :id` and the same `customer_id`. Voiding an already-voided entry → 400.
  - `POST /api/share-links` returns the existing non-revoked link for the customer or creates one with `crypto.randomBytes(18).toString("base64url")`; `url = NEXT_PUBLIC_APP_URL + "/s/" + token`.
  - `POST /api/reminders` stores `balance_at_send` computed server-side.
  - `GET /api/reports`: `totalOutstanding` = sum of positive balances; `aging` summed over customers; `collectFirst` = top 5 by risk score then balance, only balance > 0.
  - Promises whose `due_date` < today and status `open` are reported as `missed` (compute on read; no cron).
- [ ] Step 1: tests for `buildSummaries`/`sortSummaries` (2 customers, check balance, risk level, order). Step 2: fail. Step 3: implement summaries + routes. Step 4: tests pass, `npx tsc --noEmit`, `npm run lint`. Step 5: commit `feat: CRUD API routes`.

### Task A7: AI endpoints with fallback

**Files:**
- Create: `lib/server/ai/client.ts`, `lib/server/ai/parse-entry.ts`, `lib/server/ai/reminder.ts`, `lib/server/ai/risk.ts`, `app/api/ai/parse-entry/route.ts`, `app/api/ai/reminder/route.ts`
- Test: `lib/server/ai/parse-entry.test.ts`, `lib/server/ai/reminder.test.ts`

**Interfaces:**
- `getAi(): { client: OpenAI; model: string } | null` — null when `OPENAI_API_KEY` or `OPENAI_MODEL` is empty.
- `fallbackParse(text: string): ParsedEntry` — kind = "payment" if the normalized text contains `tra|da tra|gui tien|chuyen khoan|thanh toan`, else "credit"; amount = `parseAmountVi`; customerName = words before `no|lay|mua|tra|lấy` (normalized split), honorific kept; items = []; confidence 0.3.
- `parseEntry(text, customers, ai = getAi()): Promise<ParseEntryResponse>` — with AI: OpenAI Responses API with a strict JSON schema output equivalent to `ParsedEntry` (check `node_modules/openai` for the v7 structured-output helper; validate the result with `ParsedEntry.parse`). On any AI error or invalid output → `fallbackParse`. Then: `candidates = matchCustomer(parsed.customerName ?? "", customers)`; warning if items all have `unitPrice` and `sum(qty*unitPrice) !== amount` → `Tổng các món (X) khác số tiền (Y)` using `formatVnd`; warning `Chưa rõ số tiền` when amount is null.
- System prompt for parsing (Vietnamese shop context): "Bạn tách câu ghi sổ nợ của tiệm tạp hóa thành JSON. kind=credit khi khách lấy hàng/nợ thêm, payment khi khách trả. amount là tổng tiền VND (số nguyên): 85k=85000, 1tr2=1200000. Không bịa tên hay số tiền; không chắc thì để null và confidence thấp."
- `reminderFacts(customer, entries, promises, shop, statementUrl, now)` → `{ name, shopName, balance, oldestDate (dd/mm), daysOverdue, lastPaymentDate | null, promiseDate | null, url }`.
- `templateReminder(tone, facts): string`:
  - gentle: `Chào {name}, {shopName} gửi {name} thông tin sổ: hiện còn {balance}. Khi nào tiện {name} ghé hoặc chuyển khoản giúp tiệm nhé. Xem chi tiết: {url}`
  - clear: `{shopName} xin nhắc {name}: số còn nợ đến hôm nay là {balance} (từ ngày {oldestDate}). {name} xem chi tiết và chuyển khoản qua mã QR tại: {url}. Cảm ơn {name}!`
  - firm: `{shopName} thông báo: {name} còn nợ {balance}, khoản cũ nhất đã {daysOverdue} ngày. Mong {name} thanh toán trong tuần này. Chi tiết và mã QR: {url}`
- `checkNumbers(message, facts): boolean` — every number in the message (sequences of digits with `.`/`,` separators, optional `k`/`đ`/`ngày`) must equal one of: balance, daysOverdue, the day/month parts of the dates; the URL is removed before checking. Messages must contain `facts.url` and be ≤ 400 chars.
- `writeReminder(tone, facts, ai = getAi()): Promise<{ message: string; usedAi: boolean }>` — AI writes in the given tone (gentle = thân mật, không nhắc ngày; clear = nêu số và ngày; firm = lịch sự nhưng có hạn), friendly neighbour register, no threats, no shaming, must include the URL verbatim; if `checkNumbers` fails → template.
- `explainRiskAi(reasons, name, ai)` — optional rewrite of `explainRisk`; fallback to it. Used by `GET /api/customers/:id` only when `?explain=1`.
- [ ] Step 1 tests: `fallbackParse("chị Lan lấy 2 gói mì 1 thùng nước 85k")` → `{customerName: "chị Lan", kind: "credit", amount: 85000}`; `fallbackParse("anh Tuấn trả 200k")` → payment 200000; `parseEntry` with `ai = null` returns `usedAi: false` and candidate ordering; `checkNumbers` accepts the template output and rejects a message with a different amount; `writeReminder` with a fake AI returning a wrong amount → template (inject a fake `{ client, model }` whose `responses.create`/parse returns a fixed text). Step 2 fail. Step 3 implement + routes. Step 4 pass. Step 5 commit `feat: AI parse/reminder/risk with deterministic fallback`.

### Task A8: Public statement API + seed script

**Files:**
- Create: `app/api/statement/[token]/route.ts`, `lib/server/statement.ts` (+ test), `scripts/seed.ts`
- `buildStatement(shop, customer, entries, now): Statement` — pure; non-voided entries newest first; `customerName` = customer name; `vietqr` only when shop has bin + account and balance > 0 (amount = balance, memo = `TRA NO ` + stripHonorific(name)).
- Route: admin client; token not found or revoked → 404 `{ error: "Link không còn hiệu lực" }`; response header `X-Robots-Tag: noindex`; `Cache-Control: no-store`.
- `scripts/seed.ts` (run with `npx tsx --env-file=.env.local scripts/seed.ts <owner-email>`): finds the auth user by email via admin API, upserts a shop "Tạp hóa Cô Ba" (MB 970422 / 0123456789 / NGUYEN THI BA), and 6 customers with realistic histories that produce low/medium/high risk, plus one missed promise and one share link. Idempotent: deletes that shop's customers first (cascade) — allowed only for this seed shop name.
- [ ] Tests for `buildStatement` (voided excluded, vietqr null when no bank). Commit `feat: public statement API and seed data`.

### Task A9: Track A wrap-up

- [ ] `npm test`, `npx tsc --noEmit`, `npm run lint` all clean.
- [ ] Write `docs/track-a-report.md`: what is done, env vars needed, any contract changes you propose, known gaps.
- [ ] Commit `docs: track A report`.

---

# Track B — UI (Codex pane "so-no-ui", worktree `~/so-no-b`, branch `track-b`)

Design direction: calm, high-contrast, friendly; looks like a tidy paper ledger, not a bank. One accent (deep green `#0F7B5F` for "nhận tiền"/positive), red-orange `#C2410C` only for debt amounts and high risk. System font stack with good Vietnamese glyphs. Large numbers. No dark-pattern nudges.

### Task B1: API client with mock mode, UI primitives

**Files:**
- Create: `lib/client/api.ts`, `lib/client/mock.ts`, `lib/client/mock.test.ts`, `components/ui/Button.tsx`, `components/ui/Sheet.tsx`, `components/ui/MoneyInput.tsx`, `components/ui/RiskBadge.tsx`, `components/ui/Amount.tsx`, `components/AppShell.tsx`
- Modify: `app/layout.tsx` (lang="vi", metadata "Sổ Nợ", viewport), `app/globals.css`

**Interfaces:**
- Consumes: `lib/contracts.ts`, `formatVnd`/`formatDay` from `lib/core/format.ts`.
- Produces: `api` object with one typed async function per endpoint in the contract: `getShop, updateShop, listCustomers({q, sort}), createCustomer, getCustomer(id), updateCustomer, createEntry, voidEntry(id, body), createPromise, getShareLink(customerId), revokeShareLink(token), logReminder, getReports, parseEntry(text), draftReminder(customerId, tone), getStatement(token)`. Real mode: `fetch` with JSON, throws `ApiError(status, message)` from `{ error }`. Mock mode (`process.env.NEXT_PUBLIC_MOCK === "1"`): in-memory store seeded with 6 customers (same story as Track A seed: "Tạp hóa Cô Ba"; Chị Lan medium, Anh Tuấn high, Cô Hoa low, Em Minh 0đ, Chú Bảy high, Bác Năm low), computes balances simply, `parseEntry` mock uses a regex for `(\d+)k`, `draftReminder` returns a fixed gentle/clear/firm text with a `/s/demo` link, `getStatement("demo")` returns Chị Lan's statement with a sample VietQR payload string.
- `MoneyInput`: numeric keypad (`inputMode="numeric"`), shows formatted value live, quick-add chips `+10k +20k +50k +100k`, value is an integer.
- [ ] Step 1: `lib/client/mock.test.ts`: mock `createEntry` credit 50k then payment 20k changes the customer's balance by +30k; `listCustomers({q: "lan"})` finds "Chị Lan" (diacritic-insensitive). Step 2 fail. Step 3 implement. Step 4 pass + `npx tsc --noEmit`. Step 5 commit `feat: typed API client with mock mode and UI primitives`.

### Task B2: Login

**Files:** `app/login/page.tsx`, `components/LoginForm.tsx`
- Email OTP with Supabase browser client (`createBrowserClient` from `@supabase/ssr`, env `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`): step 1 email → `signInWithOtp({ email, options: { shouldCreateUser: true } })`; step 2 6-digit code → `verifyOtp({ email, token, type: "email" })` → `router.replace("/")`. In mock mode, a single "Vào bản thử" button goes to `/`.
- Errors in Vietnamese ("Mã không đúng hoặc đã hết hạn").
- [ ] Commit `feat: login page`.

### Task B3: Home

**Files:** `app/page.tsx`, `components/home/TotalCard.tsx`, `components/home/CustomerList.tsx`, `components/home/QuickEntry.tsx` (shell only here; voice in B5), `components/home/AddCustomerSheet.tsx`
- Top: shop name; big "Đang cho nợ" total (sum of positive balances); count of high-risk customers.
- Search box (diacritic-insensitive via API `q`), sort tabs: "Nợ nhiều" (balance), "Lâu nhất" (overdue), "Rủi ro" (risk).
- Each row: name, balance (orange if > 0, green "Đã trả hết" if 0), "từ 12/11" (oldestUnpaidAt), RiskBadge (only medium/high), tap → `/customers/[id]`.
- Floating "+ Khách mới" → AddCustomerSheet (name, optional phone, note) → `createCustomer`.
- Empty state: explain in one sentence + button to add the first customer.
- [ ] Commit `feat: home with totals, search, sorting`.

### Task B4: Customer page, entries, void, promise

**Files:** `app/customers/[id]/page.tsx`, `components/customer/Header.tsx`, `components/customer/Timeline.tsx`, `components/customer/EntrySheet.tsx`, `components/customer/VoidSheet.tsx`, `components/customer/PromiseSheet.tsx`, `components/customer/ShareLinkButton.tsx`
- Header: name, phone (tap to call `tel:`), balance huge, risk explanation sentence (`risk.explanation`) when medium/high.
- Actions row: **Ghi nợ** (orange), **Nhận tiền** (green), **Nhắc** (→ `/customers/[id]/remind`), **Hẹn trả**.
- EntrySheet: MoneyInput, optional items (name + qty + optional price; "Thêm món"), note, date (default now). Save → `createEntry` → optimistic timeline update. Payment sheet has a "Trả hết {balance}" shortcut.
- Timeline grouped by day; voided entries shown struck-through with the reason; tap entry → VoidSheet (reason required, optional "ghi lại" with corrected amount → `voidEntry` with `replacement`).
- ShareLinkButton: gets/creates link, copy button, "Thu hồi link" with confirm.
- [ ] Commit `feat: customer ledger page with entries, void and promises`.

### Task B5: Voice quick entry

**Files:** `components/home/QuickEntry.tsx`, `components/voice/useSpeech.ts`, `components/voice/ConfirmParsed.tsx`
- `useSpeech()`: wraps `window.SpeechRecognition || window.webkitSpeechRecognition`, `lang = "vi-VN"`, interim results; returns `{ supported, listening, transcript, start, stop, error }`. If unsupported, hide the mic and keep the text field.
- Flow: speak or type "chị Lan lấy 2 gói mì 1 thùng nước 85k" → `api.parseEntry(text)` → ConfirmParsed sheet shows: customer (pick from `candidates` or "Tạo khách mới: {name}"), kind toggle Nợ/Trả, MoneyInput prefilled, items, warnings in amber. Nothing is saved until "Lưu". Save → `createEntry({ ..., source: "voice" })`; toast "Đã ghi 85.000đ cho Chị Lan" with "Hoàn tác" (→ void with reason "Hoàn tác").
- [ ] Commit `feat: voice/text quick entry with confirmation`.

### Task B6: Reminder composer

**Files:** `app/customers/[id]/remind/page.tsx`, `components/remind/ToneTabs.tsx`, `components/remind/SendButtons.tsx`
- Tabs "Nhẹ nhàng / Rõ ràng / Nghiêm túc" → `api.draftReminder(id, tone)`; show loading skeleton; editable textarea with the message; small note "Do AI soạn, bạn có thể sửa" when `usedAi`.
- Buttons: **Zalo** (copy message to clipboard, then open `https://zalo.me/{phone}`; if no phone, only copy and say "Đã chép, dán vào Zalo"), **SMS** (`sms:{phone}?&body={encoded}`), **Sao chép**. Each logs `api.logReminder({ customerId, tone, channel, message })`.
- Show last 3 reminders sent? Not in contract → skip.
- [ ] Commit `feat: reminder composer with share buttons`.

### Task B7: Public statement page

**Files:** `app/s/[token]/page.tsx`, `components/statement/StatementView.tsx`, `components/statement/QrBlock.tsx`
- Server component fetching `GET /api/statement/:token` (absolute URL from `NEXT_PUBLIC_APP_URL`, `cache: "no-store"`); in mock mode use the mock statement. `export const metadata = { robots: { index: false } }`.
- Shows: shop name, "Sổ của {customerName}", balance big, QR (render `vietqr.payload` with `qrcode` → data URL; under it bank short name, account, account name, amount, memo), list of entries (date, Nợ/Trả, items, amount). Footer: "Sổ do {shopName} ghi. Nếu có sai sót, hãy báo trực tiếp cho tiệm."
- 404 → friendly "Link không còn hiệu lực".
- [ ] Commit `feat: public customer statement with VietQR`.

### Task B8: Reports and settings

**Files:** `app/reports/page.tsx`, `app/settings/page.tsx`, `components/reports/AgingBars.tsx`
- Reports: total outstanding, aging as 3 horizontal bars with amounts (0–7 ngày, 8–30 ngày, trên 30 ngày), "Nên thu trước" list (collectFirst) with risk explanation.
- Settings: shop name; bank select (list of `{bin, short}` — import `BANKS` from `lib/core/vietqr.ts` once Track A merges; until then keep a local copy in `lib/client/banks.ts` with the same shape), account number, account name (uppercase, no diacritics hint); save → `updateShop`; logout button.
- Bottom nav in AppShell: Sổ nợ (/), Báo cáo, Cài đặt.
- [ ] Commit `feat: reports and settings`.

### Task B9: End-to-end tests (mock mode) and wrap-up

**Files:** `playwright.config.ts`, `e2e/main-flow.spec.ts`, `docs/track-b-report.md`
- Config: `webServer: { command: "NEXT_PUBLIC_MOCK=1 npx next dev -p 3101", port: 3101, reuseExistingServer: true }`, project `Mobile Chrome` (Pixel 7 device).
- Test: open `/` (mock) → add customer "Chị Mai" → open her page → Ghi nợ 50.000 → Nhận tiền 20.000 → balance shows "30.000đ" → open Nhắc → tab Rõ ràng → message visible → back → open `/s/demo` → QR image visible.
- `npm run e2e` passes, `npx tsc --noEmit`, `npm run lint` clean.
- `docs/track-b-report.md`: screens done, screenshots paths (save to `docs/screens/*.png` via Playwright), known gaps.
- [ ] Commit `test: e2e main flow in mock mode` and `docs: track B report`.

---

# Lead (integration, not for Codex)

1. Create the Supabase project (user approval), apply `supabase/migrations/*`, run `supabase/tests/rls.sql`, check advisors.
2. Fill `.env.local` (Supabase URL/keys, `OPENAI_API_KEY`, `OPENAI_MODEL` from the user).
3. Merge `track-a` then `track-b` into `main`; resolve `BANKS` duplication (B switches to `lib/core/vietqr.ts`).
4. Run seed, run the full flow on port 3100 with a real login; e2e against real backend.
5. Ask the user before any Vercel deploy.
