import type {
  CalendarEvent,
  CalendarResponse,
  CustomerSummary,
  PayableDue,
  Promise_,
} from "../shared/contracts";
import { today } from "./format";
const stamp = (date: string) => Date.parse(date + "T00:00:00Z");
export function validDate(date: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(stamp(date)) &&
    new Date(stamp(date)).toISOString().slice(0, 10) === date
  );
}
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function monthRange(month: string) {
  return {
    from: month + "-01",
    to: new Date(stamp(shiftMonth(month, 1) + "-01") - 86400000)
      .toISOString()
      .slice(0, 10),
  };
}
export function monthCells(month: string) {
  const { from, to } = monthRange(month);
  const blanks = (new Date(stamp(from)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array(blanks).fill(null);
  for (let d = stamp(from); d <= stamp(to); d += 86400000)
    cells.push(new Date(d).toISOString().slice(0, 10));
  while (cells.length % 7) cells.push(null);
  return cells;
}
export function dueLabel(date: string | null, now = today()) {
  if (!date) return "Chưa hẹn ngày";
  const n = Math.round((stamp(date) - stamp(now)) / 86400000);
  return n === 0 ? "Hôm nay" : n < 0 ? `Quá hạn ${-n} ngày` : `Còn ${n} ngày`;
}
export function groupDays(events: CalendarEvent[]) {
  return [...new Set(events.map((e) => e.date))]
    .sort()
    .map((date) => [date, events.filter((e) => e.date === date)] as const);
}
export function swipeMonth(dx: number, dy: number) {
  return Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.5
    ? dx < 0
      ? 1
      : -1
    : 0;
}
export function buildMockCalendar({
  promises,
  customers,
  payableSchedule,
  from,
  to,
  now = today(),
}: {
  promises: Promise_[];
  customers: CustomerSummary[];
  payableSchedule: PayableDue[];
  from: string;
  to: string;
  now?: string;
}): CalendarResponse {
  if (
    !validDate(from) ||
    !validDate(to) ||
    to < from ||
    stamp(to) - stamp(from) > 62 * 86400000
  )
    throw new Error("Khoảng lịch cần hợp lệ và không vượt quá 62 ngày.");
  const rows: CalendarEvent[] = [];
  const status = (date: string) =>
    date < now
      ? ("overdue" as const)
      : date === now
        ? ("today" as const)
        : ("upcoming" as const);
  for (const p of promises) {
    const c = customers.find((c) => c.id === p.customerId);
    if (
      !c ||
      c.role !== "customer" ||
      c.balance <= 0 ||
      !["open", "missed"].includes(p.status) ||
      (p.status === "missed" && p.dueDate >= now)
    )
      continue;
    if (p.amount > 0)
      rows.push({
        id: `promise:${p.id}`,
        kind: "collect",
        date: p.dueDate,
        partyId: c.id,
        partyName: c.name,
        amount: Math.min(c.balance, p.amount),
        status: status(p.dueDate),
      });
  }
  for (const d of payableSchedule)
    if (d.amount > 0)
      rows.push({
        id: `due:${d.supplierId}:${d.dueDate}`,
        kind: "pay",
        date: d.dueDate,
        partyId: d.supplierId,
        partyName: d.supplierName,
        amount: d.amount,
        status: status(d.dueDate),
      });
  const events = rows
    .filter((e) => e.date >= from && e.date <= to)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.kind.localeCompare(b.kind) ||
        a.id.localeCompare(b.id),
    );
  return {
    from,
    to,
    events,
    overdue: rows
      .filter((e) => e.date < from && e.date < now)
      .sort(
        (a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind),
      ),
    totals: {
      collect: events
        .filter((e) => e.kind === "collect")
        .reduce((s, e) => s + e.amount, 0),
      pay: events
        .filter((e) => e.kind === "pay")
        .reduce((s, e) => s + e.amount, 0),
    },
  };
}
export function dueParties(
  parties: CustomerSummary[],
  events: CalendarEvent[],
) {
  return parties
    .filter((p) => p.balance > 0)
    .map((p) => ({
      party: p,
      date:
        events
          .filter((e) => e.partyId === p.id)
          .map((e) => e.date)
          .sort()[0] ?? null,
    }))
    .sort(
      (a, b) =>
        (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
        b.party.balance - a.party.balance,
    );
}
