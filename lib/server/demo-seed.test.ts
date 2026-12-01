import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ context: null as unknown }));
vi.mock("./auth", async () => {
  const { HttpError } = await import("./http");
  return {
    requireShop: async () => {
      if (!fake.context) throw new HttpError(401, "Vui lòng đăng nhập");
      return fake.context;
    },
  };
});
import { POST } from "@/app/api/demo/seed/route";
function context(count = 0, insertError: { code: string } | null = null) {
  const writes: { table: string; rows: Record<string, unknown>[] }[] = [];
  const scopes: unknown[][] = [];
  const patches: Record<string, unknown>[] = [];
  const shop = {
    id: "10000000-0000-4000-8000-000000000001",
    name: "Tiệm của tôi",
    bankBin: null,
    bankAccount: null,
    bankAccountName: null,
  };
  const from = vi.fn((table: string) => ({
    select: () => ({
      eq: (...args: unknown[]) => {
        scopes.push(args);
        return Promise.resolve({ count, error: null });
      },
    }),
    insert: (rows: Record<string, unknown>[] | Record<string, unknown>) => {
      writes.push({ table, rows: Array.isArray(rows) ? rows : [rows] });
      return Promise.resolve({
        data: null,
        error: table === "customers" ? insertError : null,
      });
    },
    upsert: (row: Record<string, unknown> | Record<string, unknown>[]) => {
      writes.push({ table, rows: Array.isArray(row) ? row : [row] });
      return Promise.resolve({ data: null, error: null });
    },
    update: (patch: Record<string, unknown>) => {
      patches.push(patch);
      return { eq: () => Promise.resolve({ data: null, error: null }) };
    },
  }));
  fake.context = {
    shop,
    userId: "owner",
    supabase: {
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      from,
    },
  };
  return { shop, from, writes, scopes, patches };
}
beforeEach(() => {
  fake.context = null;
});
it("requires a session", async () => expect((await POST()).status).toBe(401));
it("returns 409 for a nonempty shop without writing", async () => {
  const f = context(1);
  const r = await POST();
  expect(r.status).toBe(409);
  expect(await r.json()).toEqual({ error: "Sổ đã có khách" });
  expect(f.writes).toEqual([]);
  expect(f.scopes).toContainEqual(["shop_id", f.shop.id]);
});
it("inserts fifty-two counterparties and linked demo entries/promises using caller client", async () => {
  const f = context();
  const r = await POST();
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ created: 52 });
  const customers = f.writes.find((w) => w.table === "customers")!.rows;
  expect(customers).toHaveLength(52);
  for (const w of f.writes)
    for (const row of w.rows) {
      expect(row.shop_id).toBe(f.shop.id);
      if ("customer_id" in row)
        expect(customers.some((c) => c.id === row.customer_id)).toBe(true);
    }
  expect(
    f.writes
      .find((w) => w.table === "entries")!
      .rows.every((e) => e.created_by === "owner"),
  ).toBe(true);
});
it("handles a racing duplicate insert as 409 and stops before ledger writes", async () => {
  const f = context(0, { code: "23505" });
  expect((await POST()).status).toBe(409);
  expect(f.writes.map((w) => w.table)).toEqual(["customers"]);
});

it("preserves a custom shop name and partially configured bank", async () => {
  const f = context();
  Object.assign(f.shop, { name: "Tiệm Lan", bankAccount: "99887766" });
  expect((await POST()).status).toBe(200);
  expect(f.patches).toEqual([]);
});

it("seeds finance, pending/matched incoming, reminder history and share links scoped to this shop", async () => {
  const f = context();
  expect((await POST()).status).toBe(200);
  expect(f.writes.map((w) => w.table)).toEqual([
    "customers",
    "entries",
    "promises",
    "cash_snapshots",
    "monthly_figures",
    "reminders",
    "incoming_payments",
    "share_links",
  ]);
  expect(
    f.writes.find((w) => w.table === "monthly_figures")!.rows,
  ).toHaveLength(12);
  const incoming = f.writes.find((w) => w.table === "incoming_payments")!.rows;
  expect(incoming.filter((r) => r.status === "pending")).toHaveLength(14);
  const matched = incoming.find((r) => r.status === "matched")!;
  expect(
    f.writes
      .find((w) => w.table === "entries")!
      .rows.some(
        (e) =>
          e.id === matched.entry_id &&
          e.customer_id === matched.matched_customer_id &&
          e.amount === matched.amount,
      ),
  ).toBe(true);
});
it("retains 409 for existing shops in production, including obsolete reset query", async () => {
  vi.stubEnv("NODE_ENV", "production");
  try {
    const f = context(1);
    const r = await Reflect.apply(POST, null, [
      new Request("http://test/api/demo/seed?reset=1", { method: "POST" }),
    ]);
    expect(r.status).toBe(409);
    expect(f.writes).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("uses a single bounded batch per table for the expanded fixture", async () => {
  const f = context();
  expect((await POST()).status).toBe(200);
  expect(f.writes.find((w) => w.table === "entries")!.rows).toHaveLength(330);
  expect(new Set(f.writes.map((w) => w.table)).size).toBe(f.writes.length);
  expect(Buffer.byteLength(JSON.stringify(f.writes))).toBeLessThan(512000);
});

it("waits for every independent batch before reporting a network failure", async () => {
  const f = context();
  const original = f.from.getMockImplementation()!;
  let finished = false;
  f.from.mockImplementation((table) => {
    const query = original(table);
    if (table === "cash_snapshots")
      return {
        ...query,
        upsert: () => Promise.reject(new Error("Network failed")),
      };
    if (table === "reminders")
      return {
        ...query,
        insert: async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          finished = true;
          return { data: null, error: null };
        },
      };
    return query;
  });
  expect((await POST()).status).toBe(500);
  expect(finished).toBe(true);
});
