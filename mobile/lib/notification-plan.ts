import type { PayableDue } from "../shared/contracts";
import { day, formatVnd } from "./format";
export function notificationPlan(
  schedule: PayableDue[],
  shopId: string,
  now = new Date(),
) {
  const grouped = new Map<string, PayableDue>();
  for (const d of schedule) {
    const key = `${d.supplierId}:${d.dueDate}`;
    const prev = grouped.get(key);
    grouped.set(key, { ...d, amount: d.amount + (prev?.amount ?? 0) });
  }
  return [...grouped.values()]
    .filter((d) => d.amount > 0)
    .map((d) => ({
      identifier: `modebt-due:${shopId}:${d.supplierId}:${d.dueDate}`,
      date: new Date(Date.parse(d.dueDate + "T08:00:00+07:00") - 86400000),
      title: "Ngày mai trả tiền hàng",
      body: `${d.supplierName}: ${formatVnd(d.amount)}, hạn ${day(d.dueDate)}.`,
    }))
    .filter(
      (n) =>
        Number.isFinite(n.date.getTime()) && n.date.getTime() > now.getTime(),
    );
}
export function weekOf(date: string) {
  const d = new Date(date + "T05:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function dueWeeks(schedule: PayableDue[]) {
  const groups = new Map<string, PayableDue[]>();
  for (const d of schedule) {
    const w = weekOf(d.dueDate);
    groups.set(w, [...(groups.get(w) ?? []), d]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}
