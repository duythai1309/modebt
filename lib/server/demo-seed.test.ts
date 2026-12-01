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
    insert: (rows: Record<string, unknown>[]) => {
      writes.push({ table, rows });
      return Promise.resolve({
        data: null,
        error: table === "customers" ? insertError : null,
      });
    },
    update: (patch: Record<string, unknown>) => {
      patches.push(patch);
      return { eq: () => Promise.resolve({ data: null, error: null }) };
    },
  }));
  fake.context = { shop, userId: "owner", supabase: { rpc: vi.fn().mockResolvedValue({data:null,error:null}), from } };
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
it("inserts seventeen counterparties and linked demo entries/promises using caller client", async () => {
  const f = context();
  const r = await POST();
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ created: 17 });
  const customers = f.writes.find((w) => w.table === "customers")!.rows;
  expect(customers).toHaveLength(17);
  for (const w of f.writes)
    for (const row of w.rows) {
      expect(row.shop_id).toBe(f.shop.id);
      if (w.table !== "customers")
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
