// Temporary mobile counterpart of the round-7 brief. Lead compares with Track A's
// lib/core/todos.ts at merge; all amounts here come from the supplied ledger.
import type {
  CalendarEvent,
  CalendarResponse,
  CashDrawer,
  CustomerSummary,
  IncomingPayment,
  Promise_,
  TodoItem,
  TodoKind,
  TodoResponse,
  Weekly,
} from "../shared/contracts";
import { formatVnd, day, today } from "./format";
import { dueLabel } from "./calendar";
export type TodoInput = {
  calendar: CalendarResponse;
  customers: CustomerSummary[];
  promises: Promise_[];
  cash: CashDrawer;
  weekly: Weekly;
  incoming: IncomingPayment[];
  dueWithin7Days: number;
};
export function buildMobileTodoCandidates(
  input: TodoInput,
  date: string,
): TodoItem[] {
  const result: TodoItem[] = [];
  const make = (
    kind: TodoKind,
    priority: TodoItem["priority"],
    title: string,
    reason: string,
    action: TodoItem["action"],
    partyId: string | null = null,
    partyName: string | null = null,
    amount: number | null = null,
    dueDate: string | null = null,
    impact: string | null = null,
  ) =>
    result.push({
      id: `${kind}:${partyId ?? "shop"}:${dueDate ?? date}`,
      kind,
      priority,
      title: title.slice(0, 70),
      reason: reason.slice(0, 140),
      action,
      partyId,
      partyName,
      amount,
      dueDate,
      impact: impact?.slice(0, 40) ?? null,
    });
  const rows = [
    ...new Map(
      [...input.calendar.overdue, ...input.calendar.events].map((e) => [
        e.id,
        e,
      ]),
    ).values(),
  ];
  const days = (d: string) =>
    Math.round(
      (Date.parse(d + "T00:00:00Z") - Date.parse(date + "T00:00:00Z")) /
        86400000,
    );
  const group = (events: CalendarEvent[], byDate: boolean) => {
    const groups = new Map<string, CalendarEvent>();
    for (const e of events) {
      const key = e.partyId + (byDate ? ":" + e.date : "");
      const old = groups.get(key);
      groups.set(
        key,
        old
          ? {
              ...old,
              date: old.date < e.date ? old.date : e.date,
              amount: old.amount + e.amount,
            }
          : { ...e },
      );
    }
    return [...groups.values()];
  };
  for (const e of group(
    rows.filter((e) => e.kind === "pay" && days(e.date) <= 3),
    true,
  )) {
    make(
      "pay",
      days(e.date) <= 1 ? "high" : "medium",
      `Trả ${e.partyName}`,
      `${dueLabel(e.date, date)}, cần trả ${formatVnd(e.amount)}.`,
      { type: "payout", supplierId: e.partyId },
      e.partyId,
      e.partyName,
      e.amount,
      e.date,
      "Tránh quá hạn",
    );
  }
  for (const e of group(
    rows.filter((e) => e.kind === "collect" && e.date === date),
    true,
  )) {
    const c = input.customers.find((c) => c.id === e.partyId && c.balance > 0);
    if (!c) continue;
    const amount = Math.min(c.balance, e.amount);
    make(
      "collect",
      "high",
      `Nhận tiền ${e.partyName}`,
      `Khách hẹn trả ${formatVnd(amount)} hôm nay.`,
      { type: "payment", customerId: e.partyId },
      e.partyId,
      e.partyName,
      amount,
      e.date,
      `Thu về ${formatVnd(amount)}`,
    );
  }
  const late = group(
    rows.filter((e) => e.kind === "collect" && e.date < date),
    false,
  )
    .map((e) => ({
      ...e,
      amount: Math.min(
        e.amount,
        input.customers.find((c) => c.id === e.partyId)?.balance ?? 0,
      ),
    }))
    .filter((e) => e.amount > 0)
    .sort(
      (a, b) =>
        b.amount - a.amount ||
        a.date.localeCompare(b.date) ||
        a.partyId.localeCompare(b.partyId),
    );
  for (const e of late.slice(0, 3))
    make(
      "remind",
      "high",
      `Nhắc ${e.partyName} thanh toán`,
      `${dueLabel(e.date, date)}, còn ${formatVnd(e.amount)} theo lời hẹn.`,
      { type: "remind", customerId: e.partyId },
      e.partyId,
      e.partyName,
      e.amount,
      e.date,
      `Thu về ${formatVnd(e.amount)}`,
    );
  if (late.length > 3)
    make(
      "remind",
      "medium",
      `Nhắc ${late.length - 3} khách quá hẹn khác`,
      `${late.length - 3} khách còn ${formatVnd(late.slice(3).reduce((s, e) => s + e.amount, 0))} theo lời hẹn.`,
      { type: "link", href: "/so#ov-list-title" },
    );
  for (const c of input.customers
    .filter(
      (c) =>
        c.role === "customer" &&
        c.balance > 0 &&
        c.risk.level === "high" &&
        !input.promises.some(
          (p) => p.customerId === c.id && p.status === "open",
        ),
    )
    .sort((a, b) => b.balance - a.balance || a.id.localeCompare(b.id))
    .slice(0, 2)) {
    make(
      "promise",
      "medium",
      `Xin lời hẹn từ ${c.name}`,
      `Còn ${formatVnd(c.balance)} chưa thu, chưa có lời hẹn đang mở.`,
      { type: "promise", customerId: c.id },
      c.id,
      c.name,
      c.balance,
    );
  }
  const missing = Math.max(0, input.dueWithin7Days - input.cash.total);
  if (input.cash.updatedAt && missing > 0) {
    let remaining = input.cash.total;
    const first = rows
      .filter((e) => e.kind === "pay" && days(e.date) <= 7)
      .sort((a, b) => a.date.localeCompare(b.date))
      .find((e) => {
        remaining -= e.amount;
        return remaining < 0;
      });
    make(
      "cash",
      "high",
      `Chuẩn bị thêm ${formatVnd(missing)} trả hàng`,
      `Tiền đang có ${formatVnd(input.cash.total)}, thiếu ${formatVnd(missing)}${first ? ` từ ${day(first.date)}` : " trong 7 ngày tới"}.`,
      { type: "link", href: "/reports#dong-tien" },
      null,
      null,
      missing,
      first?.date ?? null,
    );
  } else if (
    !input.cash.updatedAt ||
    Date.parse(date + "T00:00:00Z") -
      Date.parse(today(new Date(input.cash.updatedAt)) + "T00:00:00Z") >
      3 * 86400000
  ) {
    make(
      "cash",
      "low",
      "Cập nhật tiền đang có",
      input.cash.updatedAt
        ? `Số tiền ${formatVnd(input.cash.total)} đã hơn 3 ngày chưa cập nhật.`
        : "Chưa nhập tiền đang có để đối chiếu lịch trả hàng.",
      { type: "link", href: "/cashflow" },
      null,
      null,
      input.cash.updatedAt ? input.cash.total : null,
    );
  }
  const pending = input.incoming.filter((i) => i.status === "pending");
  if (pending.length)
    make(
      "reconcile",
      "medium",
      "Đối chiếu tiền về",
      `${pending.length} khoản, tổng ${formatVnd(pending.reduce((s, i) => s + i.amount, 0))} chờ gạch sổ.`,
      { type: "link", href: "/so#incoming" },
      null,
      null,
      pending.reduce((s, i) => s + i.amount, 0),
    );
  if (input.weekly.newCredit > input.weekly.collected)
    make(
      "review",
      "low",
      "Xem lại các khoản chưa thu",
      `Tuần này bán chịu ${formatVnd(input.weekly.newCredit)}, đã thu ${formatVnd(input.weekly.collected)}.`,
      { type: "link", href: "/customers" },
      null,
      null,
      input.weekly.newCredit - input.weekly.collected,
    );
  const priorities = { high: 0, medium: 1, low: 2 };
  return result
    .sort(
      (a, b) =>
        priorities[a.priority] - priorities[b.priority] ||
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
        (b.amount ?? 0) - (a.amount ?? 0) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 8);
}
export function mockTodoResponse(
  input: TodoInput,
  now = new Date(),
): TodoResponse {
  const items = buildMobileTodoCandidates(input, today(now));
  return {
    generatedAt: now.toISOString(),
    usedAi: false,
    items,
    summary: items.length
      ? `Có ${items.length} việc nên xem hôm nay, trong đó ${items.filter((i) => i.priority === "high").length} việc cần ưu tiên. Bạn đối chiếu sổ trước khi thực hiện.`
      : "Hôm nay sổ gọn, không có việc gấp",
  };
}
