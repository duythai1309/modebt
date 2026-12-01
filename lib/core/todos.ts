import type {
  CalendarEvent,
  CashDrawer,
  CustomerSummary,
  Entry,
  TodoAction,
  TodoItem,
  Weekly,
} from "@/lib/contracts";
import { calendarToday, shiftDay } from "./calendar";
import { formatVnd } from "./format";

export type TodoInput = {
  events: CalendarEvent[];
  customers: (Pick<CustomerSummary, "id" | "name" | "balance"> & {
    risk: Pick<CustomerSummary["risk"], "level">;
  })[];
  openCustomerIds: string[];
  cash: Pick<CashDrawer, "total" | "updatedAt">;
  pendingCount: number;
  weekly: Pick<Weekly, "newCredit" | "collected">;
};
export function todoWeek(entries: Entry[], today: string): TodoInput["weekly"] {
  const monday = shiftDay(today, -((new Date(today).getUTCDay() + 6) % 7));
  const week = { newCredit: 0, collected: 0 };
  for (const e of entries) {
    if (e.voidedAt || (e.kind !== "credit" && e.kind !== "payment")) continue;
    const day = calendarToday(new Date(e.occurredAt));
    if (day >= monday && day <= today)
      week[e.kind === "credit" ? "newCredit" : "collected"] += e.amount;
  }
  return week;
}
const rank = { high: 0, medium: 1, low: 2 };
const shortDay = (day: string) => day.slice(8, 10) + "/" + day.slice(5, 7);
const link = (href: string): TodoAction => ({ type: "link", href });
export function buildTodoCandidates(
  input: TodoInput,
  today: string,
): TodoItem[] {
  const items: TodoItem[] = [];
  function add(
    kind: TodoItem["kind"],
    priority: TodoItem["priority"],
    title: string,
    reason: string,
    action: TodoAction,
    amount: number | null = null,
    dueDate: string | null = null,
    party: { id: string; name: string } | null = null,
    impact: string | null = null,
  ) {
    const clean = title
      .replace(/(?<!\p{L})nợ(?!\p{L})/giu, "")
      .replace(/\s+/g, " ")
      .trim();
    items.push({
      id: [kind, party?.id ?? "shop", dueDate ?? today].join(":"),
      kind,
      priority,
      title: clean.length > 70 ? clean.slice(0, 69).trimEnd() + "…" : clean,
      reason,
      impact,
      amount,
      dueDate,
      partyId: party?.id ?? null,
      partyName: party?.name ?? null,
      action,
    });
  }
  const parties = new Map(input.customers.map((c) => [c.id, c]));
  const past = new Map<string, CalendarEvent>(),
    current = new Map<string, CalendarEvent>();
  const payments = input.events
    .filter((e) => e.kind === "pay")
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const e of payments) {
    if (e.date > shiftDay(today, 3)) continue;
    const when = e.date < today ? "Quá hạn từ" : "Đến hạn ngày";
    add(
      "pay",
      e.date <= shiftDay(today, 1) ? "high" : "medium",
      "Trả " + e.partyName,
      when + " " + shortDay(e.date) + ", cần trả " + formatVnd(e.amount) + ".",
      { type: "payout", supplierId: e.partyId },
      e.amount,
      e.date,
      { id: e.partyId, name: e.partyName },
      "Thanh toán tiền hàng",
    );
  }
  for (const e of input.events) {
    const p = parties.get(e.partyId);
    if (
      e.kind !== "collect" ||
      !p ||
      p.balance <= 0 ||
      (e.status !== "overdue" && e.date !== today)
    )
      continue;
    const group = e.status === "overdue" ? past : current;
    const previous = group.get(p.id);
    group.set(p.id, {
      ...e,
      date: previous && previous.date < e.date ? previous.date : e.date,
      amount: Math.min(p.balance, (previous?.amount ?? 0) + e.amount),
    });
  }
  for (const e of current.values()) {
    add(
      "collect",
      "high",
      "Nhận tiền từ " + e.partyName,
      "Hôm nay khách hẹn thanh toán " + formatVnd(e.amount) + ".",
      { type: "payment", customerId: e.partyId },
      e.amount,
      e.date,
      parties.get(e.partyId),
      "Thu về " + formatVnd(e.amount),
    );
  }
  const late = [...past.values()].sort(
    (a, b) =>
      b.amount - a.amount ||
      a.date.localeCompare(b.date) ||
      a.partyId.localeCompare(b.partyId),
  );
  for (const e of late.slice(0, 3)) {
    add(
      "remind",
      "high",
      "Nhắc " + e.partyName + " thanh toán",
      "Quá hẹn từ " +
        shortDay(e.date) +
        ", còn " +
        formatVnd(e.amount) +
        " theo lời hẹn.",
      { type: "remind", customerId: e.partyId },
      e.amount,
      e.date,
      parties.get(e.partyId),
    );
  }
  if (late.length > 3) {
    const extra = late.slice(3),
      amount = extra.reduce((n, e) => n + e.amount, 0);
    add(
      "remind",
      "medium",
      `Nhắc ${extra.length} khách quá hẹn khác`,
      "Các lời hẹn còn " + formatVnd(amount) + " chưa thu.",
      link("/so#ov-list-title"),
      amount,
    );
  }
  const open = new Set(input.openCustomerIds);
  for (const p of input.customers
    .filter((p) => p.risk.level === "high" && p.balance > 0 && !open.has(p.id))
    .sort((a, b) => b.balance - a.balance || a.id.localeCompare(b.id))
    .slice(0, 2)) {
    add(
      "promise",
      "medium",
      "Xin lời hẹn từ " + p.name,
      "Còn " + formatVnd(p.balance) + " chưa thu và chưa có lời hẹn mở.",
      { type: "promise", customerId: p.id },
      p.balance,
      null,
      p,
    );
  }
  let total = 0,
    firstShort: string | null = null;
  for (const e of payments.filter(
    (e) => e.date >= today && e.date <= shiftDay(today, 6),
  )) {
    total += e.amount;
    if (total > input.cash.total && !firstShort) firstShort = e.date;
  }
  const updated =
    input.cash.updatedAt && calendarToday(new Date(input.cash.updatedAt));
  if (updated && firstShort) {
    const short = total - input.cash.total;
    add(
      "cash",
      "high",
      "Chuẩn bị tiền trả nhà cung cấp",
      "Thiếu " +
        formatVnd(short) +
        " cho 7 ngày tới, bắt đầu thiếu ngày " +
        shortDay(firstShort) +
        ".",
      link("/reports#dong-tien"),
      short,
      firstShort,
    );
  }
  if (!updated || updated < shiftDay(today, -3)) {
    add(
      "cash",
      "low",
      "Cập nhật tiền đang có",
      updated
        ? "Lần cập nhật gần nhất ngày " + shortDay(updated) + "."
        : "Sổ có 0 lần cập nhật tiền mặt và tài khoản.",
      link("/reports#dong-tien"),
      null,
      updated ? shiftDay(updated, 3) : null,
    );
  }
  if (input.pendingCount > 0)
    add(
      "reconcile",
      "medium",
      "Đối chiếu tiền về",
      `Có ${input.pendingCount} khoản tiền về chờ gạch sổ.`,
      link("/so#incoming"),
    );
  if (input.weekly.newCredit > input.weekly.collected)
    add(
      "review",
      "low",
      "Xem lại bán chịu trong tuần",
      "Tuần này bán chịu " +
        formatVnd(input.weekly.newCredit) +
        ", đã thu " +
        formatVnd(input.weekly.collected) +
        ".",
      link("/customers"),
      input.weekly.newCredit - input.weekly.collected,
    );
  return items
    .sort(
      (a, b) =>
        rank[a.priority] - rank[b.priority] ||
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
        (b.amount ?? 0) - (a.amount ?? 0) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 8);
}
export function todoSummary(items: TodoItem[]): string {
  if (!items.length) return "Hôm nay sổ gọn, không có việc gấp.";
  const urgent = items.filter((t) => t.priority === "high").length;
  return urgent
    ? `Hôm nay có ${items.length} việc nên làm, trong đó ${urgent} việc cần ưu tiên.`
    : `Hôm nay có ${items.length} việc nên xem lại trong sổ.`;
}
