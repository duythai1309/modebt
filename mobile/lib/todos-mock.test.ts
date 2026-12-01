import { expect, it } from "vitest";
import {
  buildMobileTodoCandidates,
  mockTodoResponse,
  type TodoInput,
} from "./todos-mock";
import { createMobileMock } from "./mock";
import type {
  CalendarEvent,
  CustomerSummary,
  Promise_,
} from "../shared/contracts";
const date = "2026-12-01";
function fixture(): TodoInput {
  return {
    calendar: {
      from: date,
      to: "2026-12-08",
      events: [],
      overdue: [],
      totals: { collect: 0, pay: 0 },
    },
    customers: [],
    promises: [],
    incoming: [],
    dueWithin7Days: 0,
    cash: {
      total: 10000000,
      updatedAt: "2026-12-01T00:00:00Z",
      cash: 10000000,
      bank: 0,
      reserveForSuppliers: 0,
      dueWithin7Days: 0,
      profitEstimate: 0,
      capital: 10000000,
      shortfall: 0,
      sentence: "",
    },
    weekly: {
      weekStart: date,
      weekEnd: "2026-12-07",
      collected: 0,
      newCredit: 0,
      paidSuppliers: 0,
      collectFirst: [],
      dueSoon: [],
      attention: [],
    },
  };
}
const event = (
  kind: "collect" | "pay",
  date: string,
  amount = 100000,
  partyId = "p",
): CalendarEvent => ({
  id: kind + partyId + date,
  kind,
  date,
  amount,
  partyId,
  partyName: partyId,
  status: date < "2026-12-01" ? "overdue" : "upcoming",
});
const customer = (id: string, balance = 100000): CustomerSummary => ({
  id,
  name: id,
  balance,
  role: "customer",
  phone: null,
  note: null,
  createdAt: date,
  nextDue: null,
  lastPaymentAt: null,
  oldestUnpaidAt: null,
  risk: { level: "low", score: 0, reasons: [], explanation: "" },
});
it("supplier dates: overdue/today/tomorrow high, 2-3 days medium, later omitted", () => {
  const f = fixture();
  f.calendar.events = [
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
  ].map((d) => event("pay", d));
  const items = buildMobileTodoCandidates(f, date);
  expect(items.map((i) => i.priority)).toEqual([
    "high",
    "high",
    "high",
    "medium",
    "medium",
  ]);
  expect(items.every((i) => i.action.type === "payout")).toBe(true);
});
it("today collection opens payment and respects live balance", () => {
  const f = fixture();
  f.customers = [customer("p", 70000)];
  f.calendar.events = [event("collect", date)];
  expect(buildMobileTodoCandidates(f, date)[0]).toMatchObject({
    kind: "collect",
    priority: "high",
    amount: 70000,
    action: { type: "payment", customerId: "p" },
  });
});
it("only three largest overdue customers, groups the rest and avoids duplicate same-customer reminders", () => {
  const f = fixture();
  f.customers = [1, 2, 3, 4, 5].map((n) => customer("p" + n, n * 100000));
  f.calendar.overdue = f.customers.map((c) =>
    event("collect", "2026-11-29", c.balance, c.id),
  );
  f.calendar.overdue.push(event("collect", "2026-11-28", 100000, "p5"));
  const items = buildMobileTodoCandidates(f, date);
  expect(
    items.filter((i) => i.priority === "high").map((i) => i.amount),
  ).toEqual([500000, 400000, 300000]);
  expect(items.find((i) => i.priority === "medium")).toMatchObject({
    title: "Nhắc 2 khách quá hẹn khác",
    action: { type: "link", href: "/so#ov-list-title" },
  });
});
it("promise candidates require high risk, balance and no open promise; maximum two", () => {
  const f = fixture();
  f.customers = [1, 2, 3, 4].map((n) => ({
    ...customer("p" + n, n * 100000),
    risk: { level: "high" as const, score: 90, reasons: [], explanation: "" },
  }));
  f.promises = [{ customerId: "p4", status: "open" } as Promise_];
  const items = buildMobileTodoCandidates(f, date);
  expect(items.map((i) => i.partyId)).toEqual(["p3", "p2"]);
  expect(items.every((i) => i.action.type === "promise")).toBe(true);
});
it("cash deficit reports first date of shortage; unknown/stale cash gets a low update task", () => {
  const f = fixture();
  f.cash.total = 150000;
  f.dueWithin7Days = 300000;
  f.calendar.events = [
    event("pay", "2026-12-03", 100000, "a"),
    event("pay", "2026-12-05", 200000, "b"),
  ];
  expect(
    buildMobileTodoCandidates(f, date).find((i) => i.kind === "cash"),
  ).toMatchObject({ priority: "high", amount: 150000, dueDate: "2026-12-05" });
  f.cash.updatedAt = null;
  expect(
    buildMobileTodoCandidates(f, date).find((i) => i.kind === "cash"),
  ).toMatchObject({ priority: "low", amount: null });
  f.cash.total = 10000000;
  f.cash.updatedAt = "2026-11-25T00:00:00Z";
  expect(
    buildMobileTodoCandidates(f, date).find((i) => i.kind === "cash")?.priority,
  ).toBe("low");
});
it("incoming/review, deterministic IDs, size limits and empty state", () => {
  const f = fixture();
  expect(mockTodoResponse(f, new Date(date + "T05:00:00Z")).items).toEqual([]);
  f.weekly.newCredit = 200000;
  f.weekly.collected = 100000;
  f.incoming = [
    { status: "pending", amount: 50000 } as TodoInput["incoming"][number],
  ];
  const items = buildMobileTodoCandidates(f, date);
  expect(items.map((i) => i.kind)).toEqual(["reconcile", "review"]);
  f.calendar.events = Array.from({ length: 20 }, (_, i) =>
    event("pay", date, 100000 + i, "s" + i),
  );
  const all = buildMobileTodoCandidates(f, date);
  expect(all).toHaveLength(8);
  expect(new Set(all.map((i) => i.id)).size).toBe(8);
  expect(buildMobileTodoCandidates(structuredClone(f), date)).toEqual(all);
  expect(
    all.every(
      (i) =>
        i.title.length <= 70 &&
        i.reason.length <= 140 &&
        (i.impact?.length ?? 0) <= 40,
    ),
  ).toBe(true);
  expect(JSON.stringify(all)).not.toMatch(/nợ/iu);
});
it("mock reflects a recorded payment instead of repeating a completed collection", async () => {
  const m = createMobileMock(() => new Date(date + "T05:00:00Z"));
  await m.seedDemo();
  const rice = (await m.listCustomers()).find(
    (c) => c.name === "Quán cơm Bình Dân",
  )!;
  expect(
    (await m.getTodos()).items.some(
      (i) => i.kind === "collect" && i.partyId === rice.id,
    ),
  ).toBe(true);
  await m.createEntry({ customerId: rice.id, kind: "payment", amount: 70000 });
  const after = await m.getTodos();
  expect(after.usedAi).toBe(false);
  expect(
    after.items.some((i) => i.kind === "collect" && i.partyId === rice.id),
  ).toBe(false);
});
