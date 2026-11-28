import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("defines RLS for every tenant table and atomic correction with tenant FKs", () => {
  const sql = readFileSync(
    "supabase/migrations/20261128000001_init.sql",
    "utf8",
  );
  for (const table of [
    "shops",
    "customers",
    "entries",
    "promises",
    "reminders",
    "share_links",
  ])
    expect(sql).toContain(
      `alter table public.${table} enable row level security`,
    );
  expect(sql).toContain("foreign key (customer_id, shop_id)");
  expect(sql).toContain("function public.void_entry");
  expect(sql).toContain("for update");
  expect(sql).toContain("entries are immutable");
});

it("provides an RLS-aware reconciliation view and restricts demo reset", () => {
  const sql = readFileSync(
    "supabase/migrations/20261128000001_init.sql",
    "utf8",
  );
  expect(sql).toContain(
    "view public.customer_balances with (security_invoker = true)",
  );
  expect(sql).toContain(
    "grant execute on function public.reset_seed_shop(uuid) to service_role",
  );
});

it("adds payable roles, due dates and preserves due dates on corrections", () => {
  const sql = readFileSync(
    "supabase/migrations/20261129000003_payables.sql",
    "utf8",
  );
  expect(sql).toContain("default 'customer'");
  expect(sql).toContain("'purchase','payout'");
  expect(sql).toContain("due_date is null or kind = 'purchase'");
  expect(sql).toContain("Tạp hóa Phú Lộc");
  expect(sql).toContain("replacement->>'dueDate'");
});

it("protects role consistency at the database boundary", () => {
  const sql = readFileSync(
    "supabase/migrations/20261129000003_payables.sql",
    "utf8",
  );
  expect(sql).toContain("function public.entry_role_guard");
  expect(sql).toContain("function public.party_role_guard");
});
