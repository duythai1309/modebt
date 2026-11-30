import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ finance: vi.fn() }));
vi.mock("./finance", () => ({ finance: fake.finance }));
import { GET } from "@/app/api/offers/route";
import { HttpError } from "./http";
import { drawer, profit } from "@/lib/core/finance";
beforeEach(() => vi.clearAllMocks());
it("requires a verified session through the shared cookie and bearer context", async () => {
  fake.finance.mockRejectedValue(new HttpError(401, "Vui lòng đăng nhập"));
  expect((await GET()).status).toBe(401);
});
it("returns eligible offers scoped to the caller's finance context", async () => {
  fake.finance.mockResolvedValue({
    cash: drawer(4000000, 2000000, 2650000, 1450000, 0.1, "2026-11-30"),
    monthly: profit(
      "2026-11",
      { revenue: 62400000, cogs: 53000000, expenses: 3100000 },
      null,
    ),
  });
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject([
    { id: "savings", provider: "MoMo" },
  ]);
});
