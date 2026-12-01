import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ auth: vi.fn(), rows: vi.fn() }));
vi.mock("./auth", () => ({ requireShop: fake.auth }));
vi.mock("./store", () => ({ rowsFor: fake.rows }));
import { GET } from "@/app/api/calendar/route";
import { GET as reports } from "@/app/api/reports/route";
import { HttpError } from "./http";
beforeEach(() => {
  vi.clearAllMocks();
  fake.auth.mockResolvedValue({ supabase: {}, shop: { id: "mine" } });
  fake.rows.mockResolvedValue([]);
});
it("requires the shared cookie/Bearer authentication context", async () => {
  fake.auth.mockRejectedValue(new HttpError(401, "Đăng nhập"));
  expect(
    await GET(
      new Request("http://test/api/calendar?from=2026-12-01&to=2026-12-31"),
    ),
  ).toHaveProperty("status", 401);
});
it("rejects invalid ranges with 400", async () => {
  expect(
    (
      await GET(
        new Request("http://test/api/calendar?from=2026-12-01&to=2027-04-01"),
      )
    ).status,
  ).toBe(400);
});
it("returns a scoped no-store calendar and additive report fields", async () => {
  const r = await GET(
    new Request("http://test/api/calendar?from=2026-12-01&to=2026-12-31", {
      headers: { Authorization: "Bearer test" },
    }),
  );
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toBe("no-store");
  expect(await r.json()).toMatchObject({
    events: [],
    overdue: [],
    totals: { collect: 0, pay: 0 },
  });
  expect(fake.rows.mock.calls.every((c) => c[2] === "mine")).toBe(true);
  expect(await (await reports()).json()).toMatchObject({
    collectWithin7Days: 0,
    overdueCollect: 0,
    overduePay: 0,
    totalOutstanding: 0,
    totalPayable: 0,
  });
});
