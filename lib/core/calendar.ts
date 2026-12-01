import { z } from "zod";
import type {
  CalendarEvent,
  CalendarResponse,
  CustomerSummary,
  PayableDue,
  Promise_,
} from "@/lib/contracts";

const vietnamDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
export function calendarToday(now: Date = new Date()): string {
  return vietnamDate.format(now);
}
export function shiftDay(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function validateCalendarRange(from: unknown, to: unknown) {
  return z
    .object({ from: z.iso.date(), to: z.iso.date() })
    .refine(
      ({ from, to }) =>
        to >= from && Date.parse(to) - Date.parse(from) <= 62 * 86400000,
      "Khoảng lịch tối đa 62 ngày.",
    )
    .parse({ from, to });
}
type CalendarInput = {
  promises: Promise_[];
  customers: CustomerSummary[];
  payableSchedule: PayableDue[];
  today: string;
};
function allEvents({
  promises,
  customers,
  payableSchedule,
  today,
}: CalendarInput): CalendarEvent[] {
  const parties = new Map(
    customers
      .filter((c) => c.role === "customer" && c.balance > 0)
      .map((c) => [c.id, c]),
  );
  const events: CalendarEvent[] = [];
  const status = (date: string) =>
    date < today
      ? ("overdue" as const)
      : date === today
        ? ("today" as const)
        : ("upcoming" as const);
  // Each unfinished promise remains visible, capped at the current balance.
  for (const p of [...promises].sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id),
  )) {
    const party = parties.get(p.customerId);
    if (!party || p.status === "kept") continue;
    const amount = Math.min(Math.max(0, p.amount), party.balance);
    if (!amount) continue;
    events.push({
      id: "promise:" + p.id,
      kind: "collect",
      date: p.dueDate,
      partyId: party.id,
      partyName: party.name,
      amount,
      status: p.status === "missed" ? "overdue" : status(p.dueDate),
    });
  }
  const dues = new Map<string, CalendarEvent>();
  for (const d of payableSchedule) {
    if (d.amount <= 0) continue;
    const id = "due:" + d.supplierId + ":" + d.dueDate;
    const prior = dues.get(id);
    if (prior) prior.amount += d.amount;
    else
      dues.set(id, {
        id,
        kind: "pay",
        date: d.dueDate,
        partyId: d.supplierId,
        partyName: d.supplierName,
        amount: d.amount,
        status: status(d.dueDate),
      });
  }
  return [...events, ...dues.values()];
}
const order = (a: CalendarEvent, b: CalendarEvent) =>
  a.date.localeCompare(b.date) ||
  a.kind.localeCompare(b.kind) ||
  a.partyName.localeCompare(b.partyName, "vi") ||
  a.id.localeCompare(b.id);
export function buildCalendar(
  input: CalendarInput & { from: string; to: string },
): CalendarResponse {
  const { from, to } = validateCalendarRange(input.from, input.to);
  const all = allEvents(input);
  const events = all.filter((e) => e.date >= from && e.date <= to).sort(order);
  const overdue = all
    .filter((e) => e.date < from && e.status === "overdue")
    .sort((a, b) => b.date.localeCompare(a.date) || order(a, b));
  return {
    from,
    to,
    events,
    overdue,
    totals: events.reduce(
      (sum, e) => ({ ...sum, [e.kind]: sum[e.kind] + e.amount }),
      { collect: 0, pay: 0 },
    ),
  };
}
export function calendarReportTotals(input: CalendarInput) {
  const events = allEvents(input);
  const until = shiftDay(input.today, 6);
  return {
    collectWithin7Days: events
      .filter(
        (e) =>
          e.kind === "collect" &&
          e.status !== "overdue" &&
          e.date >= input.today &&
          e.date <= until,
      )
      .reduce((sum, e) => sum + e.amount, 0),
    overdueCollect: events
      .filter((e) => e.kind === "collect" && e.status === "overdue")
      .reduce((sum, e) => sum + e.amount, 0),
    overduePay: events
      .filter((e) => e.kind === "pay" && e.status === "overdue")
      .reduce((sum, e) => sum + e.amount, 0),
  };
}
