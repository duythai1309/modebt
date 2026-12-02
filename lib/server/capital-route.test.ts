import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ requireShop: vi.fn(), loadDashboard: vi.fn() }));
vi.mock("./auth", () => ({ requireShop: fake.requireShop }));
vi.mock("./dashboard", () => ({ loadDashboard: fake.loadDashboard }));
import { GET, PUT } from "@/app/api/capital/route";
import { HttpError } from "./http";

const rows = [
  { id: "11111111-1111-4111-8111-111111111111", kind: "owner", label: "Vốn tự có", amount: "60000000", monthly_rate: null, due_date: null, note: null, updated_at: "2026-12-01T00:00:00Z" },
  { id: "22222222-2222-4222-8222-222222222222", kind: "bank_loan", label: "Vay VCB", amount: 40000000, monthly_rate: "1.20", due_date: "2026-12-06", note: null, updated_at: "2026-12-02T00:00:00Z" },
];
function supabase() {
  const rpc = vi.fn(async () => ({ data: null, error: null }));
  const table = (name: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      order: async () => ({ data: name === "capital_sources" ? rows : [], error: null }),
      maybeSingle: async () => ({ data: { cash: 1000000, bank: 2000000 }, error: null }),
    };
    return q;
  };
  return { from: vi.fn(table), rpc };
}
const reports = { totalPayable: 6000000, totalOutstanding: 1000000, dueWithin7Days: 2000000, collectWithin7Days: 500000 };
function ctx(role: "owner" | "editor" | "viewer") {
  return { supabase: supabase(), userId: "u", role, shop: { id: "shop-1", name: "Tiệm" } };
}
const put = (body: unknown) =>
  PUT(new Request("http://x/api/capital", { method: "PUT", body: JSON.stringify(body) }));
const line = { kind: "bank_loan", label: "Vay VCB", amount: 40000000, monthlyRate: 1.2, dueDate: "2026-12-06", note: null };
beforeEach(() => {
  vi.clearAllMocks();
  fake.loadDashboard.mockResolvedValue({ reports });
});
it("requires a session", async () => {
  fake.requireShop.mockRejectedValue(new HttpError(401, "Vui lòng đăng nhập"));
  expect((await GET()).status).toBe(401);
});
it("returns the code-computed summary for the caller's shop", async () => {
  fake.requireShop.mockResolvedValue(ctx("viewer"));
  const res = await GET();
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({
    totalCapital: 100000000,
    borrowed: 40000000,
    ownerShare: 60,
    monthlyInterest: 480000,
    cashOnHand: 3000000,
    payableCoverage: 0.5,
    workingCapital: -2000000,
    week: { gap: 1500000 },
    sources: [{ amount: 60000000 }, { monthlyRate: 1.2 }],
  });
});
it("lets owners/editors replace the list through the shop-scoped RPC", async () => {
  const c = ctx("editor");
  fake.requireShop.mockResolvedValue(c);
  expect((await put({ sources: [line] })).status).toBe(200);
  expect(c.supabase.rpc).toHaveBeenCalledWith("replace_capital_sources", {
    sid: "shop-1",
    lines: [{ id: null, kind: "bank_loan", label: "Vay VCB", amount: 40000000, monthly_rate: 1.2, due_date: "2026-12-06", note: null }],
  });
});
it("rejects viewers and invalid payloads without writing", async () => {
  const viewer = ctx("viewer");
  fake.requireShop.mockResolvedValue(viewer);
  expect((await put({ sources: [line] })).status).toBe(403);
  expect(viewer.supabase.rpc).not.toHaveBeenCalled();
  const owner = ctx("owner");
  fake.requireShop.mockResolvedValue(owner);
  expect((await put({ sources: Array(21).fill(line) })).status).toBe(400);
  expect((await put({ sources: [{ ...line, amount: -5 }] })).status).toBe(400);
  expect(owner.supabase.rpc).not.toHaveBeenCalled();
});
