import { expect, it } from "vitest";
import { createMock, SME_IDS } from "./mock";
it("provides today, overdue, next week and next month from the ledger, then removes a paid promise", async () => {
  const mock = createMock(() => new Date("2026-12-01T16:30:00Z"));
  await mock.seedDemo();
  const calendar = await mock.getCalendar("2026-12-01", "2027-02-01");
  expect(
    calendar.events.find((e) => e.date === "2026-12-01" && e.kind === "collect")
      ?.amount,
  ).toBe(70000);
  expect(calendar.overdue).toHaveLength(2);
  expect(calendar.events.some((e) => e.date === "2026-12-06")).toBe(true);
  expect(calendar.events.some((e) => e.date === "2027-01-02")).toBe(true);
  expect(await mock.getReports()).toMatchObject({
    collectWithin7Days: 120000,
    overdueCollect: 100000,
    overduePay: 0,
  });
  await mock.createEntry({
    customerId: SME_IDS.riceShop,
    kind: "payment",
    amount: 70000,
    items: [],
    source: "manual",
  });
  expect(
    (await mock.getCalendar("2026-12-01", "2026-12-31")).events.some(
      (e) => e.id === "promise:promise-rice",
    ),
  ).toBe(false);
});

it("mock todos use the current ledger on refresh", async () => {
  const mock = createMock(() => new Date("2026-12-01T16:30:00Z"));
  await mock.seedDemo();
  const before = await mock.getTodos();
  expect(before.usedAi).toBe(false);
  expect(before.items).toContainEqual(expect.objectContaining({kind:"collect",amount:70000}));
  await mock.createEntry({customerId: SME_IDS.riceShop, kind:"payment",amount:70000,items:[],source:"manual"});
  expect((await mock.getTodos(true)).items.some(t => t.kind === "collect" && t.partyId === SME_IDS.riceShop)).toBe(false);
});
