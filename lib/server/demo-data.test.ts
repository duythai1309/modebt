import { CreateCustomer, Item } from "@/lib/contracts";
import { expect, it } from "vitest";
import { demoCustomers, demoSupportingData } from "./demo-data";
import { aging, balance, dueSchedule } from "@/lib/core/ledger";
import { buildCalendar, calendarToday, shiftDay } from "@/lib/core/calendar";
import {
  askBuy,
  cashflow,
  drawer,
  profit,
  matchIncoming,
} from "@/lib/core/finance";
import { buildTodoPlan } from "@/lib/core/todos";
import { financeOffers } from "@/lib/core/offers";
import { buildSummaries } from "./summaries";

it.each([
  "2026-12-01T16:30:00Z",
  "2026-12-31T17:10:00Z",
  "2028-02-29T16:30:00Z",
])("covers every demo screen at %s", (iso) => {
  const now = new Date(iso),
    today = calendarToday(now),
    month = today.slice(0, 7);
  const fixtures = demoCustomers(now),
    support = demoSupportingData(now);
  expect(fixtures.filter((c) => c.role === "customer")).toHaveLength(40);
  expect(fixtures.filter((c) => c.role === "supplier")).toHaveLength(12);
  expect(new Set(fixtures.map((c) => c.phone)).size).toBe(52);
  expect(JSON.stringify(fixtures).toLowerCase()).not.toContain("nợ");
  expect(demoCustomers(now)).toEqual(fixtures);
  expect(demoSupportingData(now)).toEqual(support);
  for (const c of fixtures) {
    expect(CreateCustomer.safeParse(c).success).toBe(true);
    expect(c.entries.length).toBeGreaterThanOrEqual(3);
    expect(c.entries.length).toBeLessThanOrEqual(10);
    expect(
      c.entries.some(
        (e) => now.getTime() - Date.parse(e.occurredAt) >= 80 * 86400000,
      ),
    ).toBe(true);
    for (const e of c.entries) {
      expect(now.getTime() - Date.parse(e.occurredAt)).toBeLessThanOrEqual(
        90 * 86400000,
      );
      expect(e.amount).toBeLessThanOrEqual(10000000000);
      if (e.kind === "credit" || e.kind === "purchase") {
        expect(e.items.length).toBeGreaterThan(0);
        expect(e.items.every((item) => Item.safeParse(item).success)).toBe(
          true,
        );
        expect(
          e.items.reduce(
            (sum, item) => sum + item.qty * (item.unitPrice ?? 0),
            0,
          ),
        ).toBe(e.amount);
      }
    }
  }

  const customers = fixtures.map((c, i) => ({
    ...c,
    id: String(i),
    createdAt: now.toISOString(),
  }));
  const entries = fixtures.flatMap((c, i) =>
    c.entries.map((e, j) => ({ ...e, id: i + "-" + j, customerId: String(i) })),
  );
  const promises = fixtures.flatMap((c, i) =>
    c.promises.map((p, j) => ({
      ...p,
      id: i + "-" + j,
      customerId: String(i),
    })),
  );
  const summaries = buildSummaries(customers, entries, promises, now);
  expect(
    new Set(
      summaries.filter((c) => c.role === "customer").map((c) => c.risk.level),
    ),
  ).toEqual(new Set(["low", "medium", "high"]));
  const age = aging(
    entries.filter((e) => fixtures[Number(e.customerId)].role === "customer"),
    now,
  );
  expect(Object.values(age).every((n) => n > 0)).toBe(true);
  const schedule = fixtures.flatMap((c, i) =>
    c.role === "supplier"
      ? dueSchedule(c.entries, now).map((d) => ({
          ...d,
          supplierId: String(i),
          supplierName: c.name,
        }))
      : [],
  );
  expect(schedule.some((d) => d.dueDate < today)).toBe(true);
  expect(
    schedule.some((d, i) =>
      schedule.some(
        (o, j) =>
          i !== j && d.dueDate === o.dueDate && d.supplierId !== o.supplierId,
      ),
    ),
  ).toBe(true);
  expect(
    fixtures.some(
      (c) =>
        c.entries.some((e) => e.kind === "payout") && balance(c.entries) > 0,
    ),
  ).toBe(true);
  const calendar = buildCalendar({
    customers: summaries,
    promises,
    payableSchedule: schedule,
    today,
    from: today,
    to: shiftDay(today, 62),
  });
  const { items: todos } = buildTodoPlan({
    events: [...calendar.overdue, ...calendar.events],
    customers: summaries.filter(c => c.role === "customer"),
    openCustomerIds: promises.filter(p => p.status === "open").map(p => p.customerId),
    cash: { total: support.cash.cash + support.cash.bank, updatedAt: support.cash.updated_at },
    pendingCount: support.incoming.filter(p => p.status === "pending").length,
    weekly: { newCredit: 0, collected: 0 },
  }, today);
  expect(todos).toHaveLength(8);
  expect(todos.filter(t => t.priority === "high")).toHaveLength(3);
  for (const kind of new Set(todos.map(t => t.kind)))
    expect(todos.filter(t => t.kind === kind).length).toBeLessThanOrEqual(3);
  expect(
    calendar.events.filter((e) => e.date === today && e.kind === "collect")
      .length,
  ).toBeGreaterThanOrEqual(4);
  expect(
    calendar.events.some(
      (e) => e.date === shiftDay(today, 1) && e.kind === "collect",
    ),
  ).toBe(true);
  expect(
    calendar.events.some(
      (e) => e.date.slice(0, 7) > month && e.kind === "collect",
    ),
  ).toBe(true);
  expect(calendar.overdue.some((e) => e.kind === "collect")).toBe(true);
  const counts = [...calendar.events, ...calendar.overdue].reduce<
    Record<string, number>
  >((result, e) => {
    result[e.date] = (result[e.date] ?? 0) + 1;
    return result;
  }, {});
  expect(
    Object.values(counts).filter((count) => count >= 4).length,
  ).toBeGreaterThanOrEqual(3);
  expect(promises.some((p) => p.dueDate === shiftDay(today, -20))).toBe(true);
  expect(promises.some((p) => p.dueDate === shiftDay(today, 45))).toBe(true);
  expect(support.monthlyFigures).toHaveLength(12);
  expect(
    support.incoming.filter((p) => p.status === "pending").length,
  ).toBeGreaterThanOrEqual(10);
  expect(support.reminders.length).toBeGreaterThanOrEqual(40);

  expect(
    promises.every(
      (p) =>
        p.dueDate >= shiftDay(today, -20) && p.dueDate <= shiftDay(today, 45),
    ),
  ).toBe(true);
  expect(Object.values(counts).some((count) => count >= 4 && count <= 6)).toBe(
    true,
  );
  expect(promises.some((p) => p.status === "kept")).toBe(true);
  expect(promises.some((p) => p.status === "missed")).toBe(true);
  expect(
    fixtures.some(
      (c) =>
        c.role === "customer" && balance(c.entries) > 0 && !c.promises.length,
    ),
  ).toBe(true);
  for (const c of fixtures)
    for (const e of c.entries) {
      expect(e.amount).toBeGreaterThan(0);
      expect(Number.isInteger(e.amount)).toBe(true);
      expect(e.occurredAt <= now.toISOString()).toBe(true);
    }
  const outstanding = summaries
    .filter((c) => c.role === "customer")
    .reduce((s, c) => s + c.balance, 0);
  const payable = schedule.reduce((s, d) => s + d.amount, 0);
  const due = schedule
    .filter((d) => d.dueDate <= shiftDay(today, 7))
    .reduce((s, d) => s + d.amount, 0);
  const f = support.monthlyFigures.find((f) => f.month === month)!;
  const prev = support.monthlyFigures.find((f) => f.month !== month)!;
  const monthly = profit(month, f, prev);
  expect(monthly.profit).toBeGreaterThan(0);
  expect(monthly.previousProfit).toBeGreaterThan(0);
  const cash = drawer(
    support.cash.cash,
    support.cash.bank,
    payable,
    due,
    monthly.profit! / monthly.revenue!,
    now.toISOString(),
  );
  expect(
    financeOffers({ cash, profit: monthly }).some((o) => o.id === "savings"),
  ).toBe(true);
  const ask = askBuy(
    "Nhập thêm 8 triệu bánh kẹo được không?",
    cash.total,
    due,
    outstanding,
    cashflow(today, schedule, promises),
  );
  expect(
    financeOffers({ cash, profit: monthly, askBuy: ask }).some(
      (o) => o.id === "paylater",
    ),
  ).toBe(true);
  expect(
    entries.some(
      (e) =>
        e.kind === "payment" && calendarToday(new Date(e.occurredAt)) === today,
    ),
  ).toBe(true);
  expect(
    entries.some(
      (e) =>
        e.kind === "payout" && calendarToday(new Date(e.occurredAt)) === today,
    ),
  ).toBe(true);
  const pending = support.incoming.filter((p) => p.status === "pending");
  expect(pending.length).toBeGreaterThanOrEqual(2);
  expect(
    pending.some((p) => matchIncoming(p.amount, p.memo, summaries).confident),
  ).toBe(true);
  expect(
    pending.some((p) => !matchIncoming(p.amount, p.memo, summaries).confident),
  ).toBe(true);
  expect(support.reminders.length).toBeGreaterThan(0);
  expect(now.toISOString()).toBe(iso.replace("Z", ".000Z"));
});
