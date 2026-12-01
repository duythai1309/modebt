import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ requireShop: vi.fn() }));
vi.mock("./auth", () => ({ requireShop: fake.requireShop }));
import { GET as reports } from "@/app/api/reports/route";
import { GET as customers } from "@/app/api/customers/route";
import { POST as entry } from "@/app/api/entries/route";
import { POST as share } from "@/app/api/share-links/route";
import { demoCustomers } from "./demo-data";
beforeEach(() => fake.requireShop.mockReset());
function context() {
  const now = new Date();
  const cs = demoCustomers(now);
  const data: Record<string, Record<string, unknown>[]> = {
    customers: cs.map((c, i) => ({
      id: `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      name: c.name,
      role: c.role,
      created_at: now.toISOString(),
    })),
    entries: cs.flatMap((c, i) =>
      c.entries.map((e, j) => ({
        id: `${i}-${j}`,
        customer_id: `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
        kind: e.kind,
        amount: e.amount,
        occurred_at: e.occurredAt,
        source: e.source,
        due_date: e.dueDate,
      })),
    ),
    promises: [],
  };
  const inserted = vi.fn();
  const from = vi.fn((table: string) => {
    let rows = data[table] ?? [];
    const q = {
      select: () => q,
      eq: (key: string, value: string) => {
        if (key === "id") rows = rows.filter((r) => r.id === value);
        return q;
      },
      is: () => q,
      order: () => q,
      range: () => q,
      then: (resolve: (v: unknown) => unknown) =>
        Promise.resolve({ data: rows, error: null }).then(resolve),
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      insert: inserted,
    };
    return q;
  });
  fake.requireShop.mockResolvedValue({
    shop: { id: "shop" },
    supabase: { from },
    userId: "owner",
  });
  return { data, inserted };
}
it("reports separate receivables and payables, and aggregates only due portions", async () => {
  const { data } = context();
  const totals = (role: string) =>
    data.customers
      .filter((c) => c.role === role)
      .reduce(
        (sum, c) =>
          sum +
          data.entries
            .filter((e) => e.customer_id === c.id)
            .reduce(
              (n, e) =>
                n +
                (["credit", "purchase"].includes(String(e.kind))
                  ? Number(e.amount)
                  : -Number(e.amount)),
              0,
            ),
        0,
      );
  const r = await reports();
  expect(r.status).toBe(200);
  const body = await r.json();
  expect(body.totalOutstanding).toBe(totals("customer"));
  expect(body.totalPayable).toBe(2460000);
  expect(body.totalPayable).toBe(totals("supplier"));
  expect(
    Object.values(body.aging).reduce<number>((sum, n) => sum + Number(n), 0),
  ).toBe(body.totalOutstanding);
  expect(Object.values(body.aging).every((n) => Number(n) > 0)).toBe(true);
  expect(body.dueWithin7Days).toBeGreaterThan(0);
  expect(body.payableSchedule.length).toBeGreaterThanOrEqual(12);
  expect(
    body.payableSchedule.reduce(
      (sum: number, d: { amount: number }) => sum + d.amount,
      0,
    ),
  ).toBe(body.totalPayable);
  expect(
    body.collectFirst.every((c: { role: string }) => c.role === "customer"),
  ).toBe(true);
});
it("filters supplier query and orders next due", async () => {
  context();
  const r = await customers(
    new Request("http://test/api/customers?role=supplier&sort=due"),
  );
  const body = await r.json();
  expect(body).toHaveLength(12);
  const dates = body.map(
    (c: { nextDue: { dueDate: string } }) => c.nextDue.dueDate,
  );
  expect(dates).toEqual([...dates].sort());
  expect(body[0].nextDue.amount).toBeGreaterThan(0);
  expect(body.every((c: { balance: number }) => c.balance > 0)).toBe(true);
});
it("rejects customer-kind writes and sharing for suppliers before any insert", async () => {
  const { data, inserted } = context();
  const customerId = data.customers.find((c) => c.role === "supplier")!.id;
  const req = (body: unknown) =>
    new Request("http://test", { method: "POST", body: JSON.stringify(body) });
  expect(
    (await entry(req({ customerId, kind: "credit", amount: 100 }))).status,
  ).toBe(400);
  expect((await share(req({ customerId }))).status).toBe(400);
  expect(inserted).not.toHaveBeenCalled();
});
