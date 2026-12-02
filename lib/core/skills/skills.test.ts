import { expect, it } from "vitest";
import type { CustomerSummary, CalendarEvent, Entry } from "../../contracts";
import {
  readTool,
  runCodeSkill,
  duplicateEntries,
  mockSkill,
  type SkillContext,
} from "./index";
const now = "2026-12-02T03:00:00Z";
const parties = [
  { id: "a", name: "Cửa hàng An", role: "supplier", balance: 700 },
  { id: "b", name: "Cửa hàng Bình", role: "supplier", balance: 600 },
  { id: "c", name: "Cô Lan", role: "customer", balance: 800 },
  { id: "d", name: "Cô Mai", role: "customer", balance: 900 },
] as CustomerSummary[];
const events = [
  { id: "a", partyId: "a", kind: "pay", date: "2026-12-01", amount: 700 },
  { id: "b", partyId: "b", kind: "pay", date: "2026-12-02", amount: 600 },
  { id: "c", partyId: "c", kind: "collect", date: "2026-12-01", amount: 800 },
] as CalendarEvent[];
const ctx: SkillContext = {
  now,
  parties,
  events,
  cash: { cash: 900, bank: 200 },
};
it("allocates earliest supplier dues, reserves funds and never spends future collections", () => {
  const r = runCodeSkill("supplier_payment_plan", { reserve: 100 }, ctx);
  const card = r.cards[0];
  expect(card.type).toBe("plan");
  if (card.type !== "plan") return;
  expect(card.plan.items.map((a) => a.entry?.amount)).toEqual([700, 300]);
  expect(card.plan.totals).toEqual({
    available: 1000,
    allocated: 1000,
    shortfall: 300,
  });
  expect(ctx.cash?.cash).toBe(900);
  expect(
    runCodeSkill("supplier_payment_plan", { reserve: 5000 }, ctx).cards[0],
  ).toMatchObject({ plan: { items: [], totals: { allocated: 0 } } });
});
it("prioritizes overdue customers before larger undated balances", () => {
  const c = runCodeSkill("collect_priority", {}, ctx).cards[0];
  expect(c).toMatchObject({
    type: "ranking",
    items: [{ partyId: "c" }, { partyId: "d" }],
  });
});
it("closes the day and calculates counted cash discrepancy without inventing cash channels", () => {
  const r = runCodeSkill("end_of_day_close", { countedCash: 850 }, ctx);
  expect(r.cards[1]).toMatchObject({ rows: [{ amount: -50 }] });
  expect(r.cards[2]).toMatchObject({
    plan: { items: [{ cash: { cash: 850, bank: 200 } }] },
  });
});
it("blocks plan writes for viewers", () => {
  expect(
    runCodeSkill("supplier_payment_plan", {}, { ...ctx, viewer: true })
      .cards[0],
  ).toMatchObject({ plan: { items: [] } });
  expect(
    runCodeSkill(
      "end_of_day_close",
      { countedCash: 500 },
      { ...ctx, viewer: true },
    ).cards.some((c) => c.type === "plan"),
  ).toBe(false);
});
it("validates bounded read arguments and excludes voided/future/wrong-role entries", () => {
  expect(() => readTool("search_entries", { limit: 31 }, ctx)).toThrow();
  expect(() => readTool("cashflow_forecast", { days: 9 }, ctx)).toThrow();
  expect(() => readTool("get_profit", { period: "custom" }, ctx)).toThrow();
  const entries = [
    {
      id: "1",
      customerId: "c",
      kind: "credit",
      amount: 500,
      occurredAt: "2026-12-01T03:00:00Z",
      voidedAt: null,
    },
    {
      id: "2",
      customerId: "c",
      kind: "credit",
      amount: 500,
      occurredAt: "2026-12-01T03:09:00Z",
      voidedAt: null,
    },
    {
      id: "3",
      customerId: "c",
      kind: "credit",
      amount: 500,
      occurredAt: "2026-12-01T03:10:00Z",
      voidedAt: "2026-12-01",
    },
  ] as Entry[];
  expect(duplicateEntries(entries).map((e) => e.id)).toEqual(["2"]);
  expect(
    readTool(
      "search_entries",
      { partyName: "Lan", limit: 1 },
      { ...ctx, entries },
    ).cards[0],
  ).toMatchObject({ items: [{ id: "2" }] });
});
it("computes FIFO aging in four buckets and uses calendar days in Vietnam", () => {
  const entries = [
    {
      id: "1",
      customerId: "c",
      kind: "credit",
      amount: 500,
      occurredAt: "2026-09-01T03:00:00Z",
      voidedAt: null,
    },
    {
      id: "2",
      customerId: "c",
      kind: "credit",
      amount: 300,
      occurredAt: "2026-12-01T20:00:00Z",
      voidedAt: null,
    },
    {
      id: "3",
      customerId: "c",
      kind: "payment",
      amount: 200,
      occurredAt: now,
      voidedAt: null,
    },
  ] as Entry[];
  expect(
    readTool("get_aging", { role: "customer" }, { ...ctx, entries }).cards[0],
  ).toMatchObject({
    buckets: [{ amount: 300 }, { amount: 0 }, { amount: 0 }, { amount: 300 }],
  });
});
it("never prorates monthly figures to fake daily profit", () => {
  const figures = [
    { month: "2026-12", revenue: 1000, cogs: 600, expenses: 100 },
  ];
  expect(
    readTool("get_profit", { period: "month" }, { ...ctx, figures }).cards[0],
  ).toMatchObject({
    rows: [{ amount: 1000 }, { amount: 600 }, { amount: 300 }],
  });
  expect(
    readTool("get_profit", { period: "today" }, { ...ctx, figures }).cards[0],
  ).toMatchObject({ rows: [] });
});
it.each([
  "Hôm nay nên thu ai trước?",
  "Lập kế hoạch trả nhà cung cấp",
  "Chốt sổ cuối ngày",
  "Đối chiếu với Cô Lan",
  "Tuần tới có đủ tiền không",
  "Dọn sổ giúp mình",
])("recognizes %s without AI", (text) => {
  expect(mockSkill(text, ctx)).not.toBeNull();
  expect(mockSkill(text, ctx)?.suggestions).toEqual([]);
});

it("compares monthly profit by code, forecasts overdue dues and never ranks an undated charge as overdue", () => {
  const figures = [
    { month: "2026-12", revenue: 1000, cogs: 500, expenses: 100 },
    { month: "2026-11", revenue: 900, cogs: 500, expenses: 100 },
  ];
  expect(
    readTool(
      "compare_periods",
      { period: "month", metric: "profit" },
      { ...ctx, figures },
    ).cards[0],
  ).toMatchObject({ current: 400, previous: 300, delta: 100 });
  const forecast = readTool("cashflow_forecast", { days: 7 }, ctx).cards[0];
  expect(forecast).toMatchObject({
    opening: 1100,
    days: expect.arrayContaining([
      { inflow: 800, outflow: 1300, closing: 600, date: "2026-12-02" },
    ]),
  });
  const rank = readTool(
    "rank_parties",
    { role: "supplier", by: "overdue_days" },
    {
      ...ctx,
      parties: parties.map((p) => ({
        ...p,
        oldestUnpaidAt: "2025-01-01T00:00:00Z",
      })),
    },
  ).cards[0];
  expect(rank).toMatchObject({
    items: [
      { partyId: "a", reason: "Quá hẹn 1 ngày" },
      { partyId: "b", reason: "Quá hẹn 0 ngày" },
    ],
  });
});

it("asks for a missing collection promise date instead of guessing today", () => {
  const r = runCodeSkill("collect_priority", { createPromises: true }, ctx);
  expect(r.cards.some((c) => c.type === "plan")).toBe(false);
  expect(r.reply).toContain("ngày nào");
  expect(
    runCodeSkill(
      "collect_priority",
      { createPromises: true, dueDate: "2026-12-03" },
      ctx,
    ).cards[1],
  ).toMatchObject({
    plan: {
      items: expect.arrayContaining([
        expect.objectContaining({
          promise: expect.objectContaining({ dueDate: "2026-12-03" }),
        }),
      ]),
    },
  });
});

it("payment plan wording omits zero clauses and explains real shortages", () => {
  const enough = runCodeSkill(
    "supplier_payment_plan",
    {},
    { ...ctx, cash: { cash: 2000, bank: 0 } },
  );
  expect(enough.reply).toContain("Bạn đang có 2.000đ, đủ trả 2 khoản");
  expect(enough.reply).not.toMatch(/giữ lại|thiếu|dự thu|vốn lưu động/);
  const short = runCodeSkill("supplier_payment_plan", { reserve: 100 }, ctx);
  expect(short.reply).toContain("chừa 100đ");
  expect(short.reply).toContain("Còn thiếu 300đ để trả hết.");
  const none = runCodeSkill(
    "supplier_payment_plan",
    {},
    { ...ctx, cash: { cash: 0, bank: 0 } },
  );
  expect(none.reply).not.toMatch(/(?:^|\s)0đ/);
  expect(none.reply).toContain("Còn thiếu 1.300đ");
  expect(
    runCodeSkill("supplier_payment_plan", {}, { ...ctx, events: [] }).reply,
  ).toContain("không có khoản trả");
});
it("collection and close replies are contextual, without zero-count filler or confirmation requests for read-only summaries", () => {
  const collect = runCodeSkill("collect_priority", {}, ctx);
  expect(JSON.stringify(collect)).not.toMatch(/0 ngày|0 lần/);
  const close = runCodeSkill("end_of_day_close", {}, ctx);
  expect(close.reply).toBe("Hôm nay chưa có giao dịch nào.");
  expect(close.reply).not.toContain("Xác nhận");
  expect(
    runCodeSkill("end_of_day_close", { countedCash: 900 }, ctx).reply,
  ).toContain("khớp với lần cập nhật");
});
