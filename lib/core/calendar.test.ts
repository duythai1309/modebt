import { expect, it } from "vitest";
import type { CustomerSummary, Promise_ } from "@/lib/contracts";
import { buildCalendar, calendarToday, calendarReportTotals } from "./calendar";
const customer = {
  id: "c",
  name: "Tiệm An",
  role: "customer",
  balance: 100,
} as CustomerSummary;
const promise = (
  id: string,
  dueDate: string,
  status: Promise_["status"] = "open",
  amount = 60,
): Promise_ => ({ id, customerId: "c", dueDate, status, amount });
const base = {
  customers: [customer],
  promises: [],
  payableSchedule: [],
  from: "2026-12-01",
  to: "2026-12-31",
  today: "2026-12-01",
};
it("builds today's collect before pay, merges supplier dates and totals only the range", () => {
  const result = buildCalendar({
    ...base,
    promises: [promise("a", base.today)],
    payableSchedule: [
      { supplierId: "s", supplierName: "Kho", dueDate: base.today, amount: 20 },
      { supplierId: "s", supplierName: "Kho", dueDate: base.today, amount: 30 },
    ],
  });
  expect(result.events.map((e) => [e.id, e.status, e.amount])).toEqual([
    ["promise:a", "today", 60],
    ["due:s:2026-12-01", "today", 50],
  ]);
  expect(result.totals).toEqual({ collect: 60, pay: 50 });
});
it("keeps all past overdue before from, newest first, ignores settled and kept promises", () => {
  const result = buildCalendar({
    ...base,
    from: "2026-12-10",
    promises: [
      promise("old", "2026-11-20", "missed", 20),
      promise("new", "2026-11-28", "open", 20),
      promise("kept", "2026-11-29", "kept"),
    ],
    customers: [customer, { ...customer, id: "paid", balance: 0 }],
    payableSchedule: [
      {
        supplierId: "s",
        supplierName: "Kho",
        dueDate: "2026-11-25",
        amount: 10,
      },
    ],
  });
  expect(result.overdue.map((e) => e.id)).toEqual([
    "promise:new",
    "due:s:2026-11-25",
    "promise:old",
  ]);
  expect(result.totals).toEqual({ collect: 0, pay: 0 });
  expect(
    buildCalendar({
      ...base,
      customers: [{ ...customer, balance: 0 }],
      promises: [promise("paid", base.today, "missed")],
    }).events,
  ).toEqual([]);
});
it("caps each promise at current balance while retaining every unfinished promise", () => {
  const result = buildCalendar({
    ...base,
    promises: [
      promise("b", "2026-12-03", "open", 200),
      promise("a", "2026-11-30", "missed", 200),
    ],
  });
  expect(result.overdue[0].amount).toBe(100);
  expect(result.events[0].amount).toBe(100);
});
it.each([
  ["2026-02-30", "2026-03-02"],
  ["2026-12-02", "2026-12-01"],
  ["2026-12-01", "2027-02-02"],
])("rejects invalid/inverted/overlong range %s", (from, to) => {
  expect(() => buildCalendar({ ...base, from, to })).toThrow();
});
it("accepts exactly 62 days and includes the last date", () => {
  expect(
    buildCalendar({
      ...base,
      to: "2027-02-01",
      promises: [promise("edge", "2027-02-01")],
    }).events,
  ).toHaveLength(1);
});
it("uses Vietnam dates across midnight and 23:30", () => {
  expect(calendarToday(new Date("2026-12-01T16:30:00Z"))).toBe("2026-12-01");
  expect(calendarToday(new Date("2026-12-01T17:01:00Z"))).toBe("2026-12-02");
});
it("computes seven inclusive days and overdue totals", () => {
  const result = calendarReportTotals({
    customers: [{ ...customer, balance: 1000 }],
    promises: [
      promise("past", "2026-11-30", "missed", 10),
      promise("today", "2026-12-01", "open", 20),
      promise("last", "2026-12-07", "open", 30),
      promise("outside", "2026-12-08", "open", 40),
    ],
    payableSchedule: [
      {
        supplierId: "s",
        supplierName: "Kho",
        dueDate: "2026-11-30",
        amount: 15,
      },
    ],
    today: base.today,
  });
  expect(result).toEqual({
    collectWithin7Days: 50,
    overdueCollect: 10,
    overduePay: 15,
  });
});
