import { expect, it } from "vitest";
import { drawer, profit, cashflow, askBuy, matchIncoming } from "./finance";
it("splits the sample drawer and preserves the total", () => {
  const d = drawer(1800000, 2400000, 2650000, 1450000, 500000, null);
  expect([d.reserveForSuppliers, d.capital, d.profitEstimate]).toEqual([
    2650000, 1050000, 500000,
  ]);
  expect(drawer(100, 0, 200, 200, -50, null).shortfall).toBe(100);
});
it("calculates profit, including losses and missing figures", () => {
  expect(
    profit(
      "2026-11",
      { revenue: 62400000, cogs: 53000000, expenses: 3100000 },
      null,
    ).profit,
  ).toBe(6300000);
  expect(profit("2026-11", null, null).profit).toBeNull();
  expect(
    profit("2026-11", { revenue: 0, cogs: 50, expenses: 10 }, null).profit,
  ).toBe(-60);
});
it("builds 14 Vietnam calendar days and excludes closed promises", () => {
  const days = cashflow(
    "2026-11-30",
    [{ dueDate: "2026-12-01", amount: 600000 }],
    [
      { dueDate: "2026-12-01", amount: 20, status: "open" },
      { dueDate: "2026-12-01", amount: 30, status: "kept" },
    ],
  );
  expect(days).toHaveLength(14);
  expect(days[1]).toEqual({ date: "2026-12-01", outflow: 600000, inflow: 20 });
});
it("suggests 3 million for the sample purchase, with conditional collection", () => {
  expect(
    askBuy(
      "Nhập thêm 8 triệu bánh kẹo Tết được không?",
      4200000,
      1450000,
      730000,
      [],
    ),
  ).toMatchObject({
    verdict: "partial",
    suggestedAmount: 3000000,
    requestedAmount: 8000000,
  });
  expect(askBuy("nhập 500k", 0, 100, 0, []).verdict).toBe("no");
});
it("matches an unaccented business memo and leaves CK uncertain", () => {
  const cs = [
    {
      id: "a",
      name: "Quán cà phê Góc Phố",
      balance: 330000,
      role: "customer" as const,
    },
  ];
  expect(matchIncoming(330000, "GOC PHO TT", cs).confident).toBe(true);
  expect(matchIncoming(150000, "CK", cs).confident).toBe(false);
});
