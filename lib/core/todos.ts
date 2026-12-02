import type {
  CalendarEvent,
  CapitalSummary,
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
  // Vòng 11: nguồn vốn (tuỳ chọn — thiếu thì bỏ qua các gợi ý vốn)
  capital?: Pick<
    CapitalSummary,
    "sources" | "payableCoverage" | "cashOnHand" | "totalPayable"
  >;
};
/** Khách quá hẹn tổng ≥ mức này mới gợi ý "Thu X để giảm vay". */
export const HIGH_RATE = 2;
export const BIG_OVERDUE = 500_000;
/** Khách rủi ro vừa còn từ mức này trở lên cũng được gợi ý xin lời hẹn. */
export const PROMISE_ASK_MIN = 1_000_000;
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
export type TodoOptions = {
  /** false (web): không sinh việc "Nhắc X"; khách quá hẹn thành "Nhận tiền từ X". Mặc định true (app iPhone). */
  remind?: boolean;
};
export function buildTodoPlan(
  input: TodoInput,
  today: string,
  options: TodoOptions = {},
) {
  const remind = options.remind ?? true;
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
  const overdueBySupplier = new Map<string, CalendarEvent>();
  for (const e of payments.filter((e) => e.date < today)) {
    const previous = overdueBySupplier.get(e.partyId);
    if (previous) previous.amount += e.amount;
    else overdueBySupplier.set(e.partyId, { ...e });
  }
  for (const e of [
    ...overdueBySupplier.values(),
    ...payments.filter((e) => e.date >= today),
  ]) {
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
      e.date < today ? "Tránh quá hạn thêm" : "Giữ uy tín với NCC",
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
  for (const e of past.values()) {
    add(
      remind ? "remind" : "collect",
      "high",
      remind
        ? "Nhắc " + e.partyName + " thanh toán"
        : "Nhận tiền từ " + e.partyName,
      "Quá hẹn từ " +
        shortDay(e.date) +
        ", còn " +
        formatVnd(e.amount) +
        " theo lời hẹn.",
      remind
        ? { type: "remind", customerId: e.partyId }
        : { type: "payment", customerId: e.partyId },
      e.amount,
      e.date,
      parties.get(e.partyId),
      "Có thể thu " + formatVnd(e.amount),
    );
  }
  const open = new Set(input.openCustomerIds);
  for (const p of input.customers
    .filter(
      (p) =>
        (p.risk.level === "high" ||
          // Vòng 12: khách rủi ro vừa nhưng còn nhiều tiền (≥ 1 triệu) cũng cần xin lời hẹn.
          (p.risk.level === "medium" && p.balance >= PROMISE_ASK_MIN)) &&
        p.balance > 0 &&
        !open.has(p.id),
    )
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
  const capital = input.capital;
  if (capital) {
    const keyed = (key: string) => (items.at(-1)!.id = "cash:" + key);
    const shortOfPay = !!(updated && firstShort);
    if (
      updated &&
      !shortOfPay &&
      capital.payableCoverage !== null &&
      capital.payableCoverage < 1
    ) {
      const gap = capital.totalPayable - capital.cashOnHand;
      add(
        "cash",
        "medium",
        "Cân đối tiền để trả nhà cung cấp",
        "Tiền đang có " +
          formatVnd(capital.cashOnHand) +
          " chỉ đủ " +
          Math.round(capital.payableCoverage * 100) +
          "% phải trả " +
          formatVnd(capital.totalPayable) +
          ".",
        link("/so#nguon-von"),
        gap,
      );
      keyed("coverage:" + today);
    }
    for (const s of capital.sources) {
      if (
        s.kind === "owner" ||
        !s.amount ||
        !s.dueDate ||
        s.dueDate < today ||
        s.dueDate > shiftDay(today, 7)
      )
        continue;
      add(
        "cash",
        s.dueDate <= shiftDay(today, 2) ? "high" : "medium",
        "Chuẩn bị tất toán " + s.label,
        "Đáo hạn ngày " +
          shortDay(s.dueDate) +
          ", cần " +
          formatVnd(s.amount) +
          ".",
        link("/so#nguon-von"),
        s.amount,
        s.dueDate,
        null,
        "Tránh phạt trễ hạn",
      );
      keyed("capital:" + s.id);
    }
    const overdue = [...past.values()].reduce((n, e) => n + e.amount, 0);
    const costly = capital.sources
      .filter(
        (s) =>
          s.kind !== "owner" &&
          s.amount > 0 &&
          (s.monthlyRate ?? 0) > HIGH_RATE,
      )
      .sort((a, b) => (b.monthlyRate ?? 0) - (a.monthlyRate ?? 0))[0];
    if (costly && overdue >= BIG_OVERDUE) {
      const x = Math.min(overdue, costly.amount);
      add(
        "cash",
        "medium",
        "Thu " + formatVnd(x) + " để giảm vay",
        costly.label +
          " lãi " +
          String(costly.monthlyRate).replace(".", ",") +
          "%/tháng, khách quá hẹn còn " +
          formatVnd(overdue) +
          ".",
        link("/customers"),
        x,
        null,
        null,
        "Bớt lãi vay",
      );
      keyed("interest:" + today);
    }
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
  function score(t: TodoItem) {
    const daysLate = t.dueDate
      ? (Date.parse(today) - Date.parse(t.dueDate)) / 86400000
      : 0;
    const weight =
      daysLate > 0
        ? 2 + daysLate
        : daysLate === 0
          ? 2
          : daysLate === -1
            ? 1.5
            : 1;
    return (t.amount ?? 0) * weight;
  }
  const byScore = (a: TodoItem, b: TodoItem) =>
    score(b) - score(a) ||
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
    a.id.localeCompare(b.id);
  // Reserve a slot for the grouped action if overdue rows would fall outside the kind limit.
  const excluded = new Set<TodoItem>();
  for (const kind of ["pay", remind ? "remind" : "collect"] as const) {
    const sorted = items
      .filter((t) => t.kind === kind)
      .sort((a, b) => rank[a.priority] - rank[b.priority] || byScore(a, b));
    const overdue = (t: TodoItem) => !!t.dueDate && t.dueDate < today;
    if (!sorted.slice(3).some(overdue)) continue;
    const extra = sorted.slice(2).filter(overdue);
    const count = new Set(extra.map((t) => t.partyId)).size;
    const amount = extra.reduce((n, t) => n + (t.amount ?? 0), 0);
    extra.forEach((t) => excluded.add(t));
    const label =
      kind === "pay"
        ? `Trả ${count} nhà cung cấp quá hạn khác`
        : remind
          ? `Nhắc ${count} khách quá hẹn khác`
          : `Thu ${count} khách quá hẹn khác`;
    add(
      kind,
      "medium",
      label + " (tổng " + formatVnd(amount) + ")",
      "Tổng các khoản còn lại là " + formatVnd(amount) + ".",
      link("/so#ov-list-title"),
      amount,
      null,
      null,
      kind === "pay" ? "Tránh quá hạn thêm" : "Có thể thu " + formatVnd(amount),
    );
  }
  const grouped = (t: TodoItem) =>
    t.action.type === "link" && t.action.href === "/so#ov-list-title";
  const all = items
    .filter((t) => !excluded.has(t))
    .sort((a, b) => rank[a.priority] - rank[b.priority] || byScore(a, b));
  const selected: TodoItem[] = [];
  const counts = new Map<TodoItem["kind"], number>();
  function take(t: TodoItem) {
    selected.push(t);
    counts.set(t.kind, (counts.get(t.kind) ?? 0) + 1);
  }
  const reservedKinds = new Set(all.filter(grouped).map((t) => t.kind));
  for (const t of all.filter((t) => t.priority === "high")) {
    if (
      selected.length < 3 &&
      (counts.get(t.kind) ?? 0) < (reservedKinds.has(t.kind) ? 2 : 3)
    )
      take(t);
    else t.priority = "medium";
  }
  for (const priority of ["medium", "low"] as const) {
    let pool = all.filter(
      (t) => t.priority === priority && (counts.get(t.kind) ?? 0) < 3,
    );
    while (selected.length < 8 && pool.length) {
      pool.sort(
        (a, b) =>
          Number(grouped(b)) - Number(grouped(a)) ||
          (counts.get(a.kind) ?? 0) - (counts.get(b.kind) ?? 0) ||
          byScore(a, b),
      );
      const t = pool.shift()!;
      take(t);
      if (counts.get(t.kind) === 3)
        pool = pool.filter((other) => other.kind !== t.kind);
    }
  }
  const scheduled = [...current.values()];
  const collectTotal = scheduled.reduce((n, e) => n + e.amount, 0);
  const due = payments.filter((e) => e.date <= today);
  const payTotal = due.reduce((n, e) => n + e.amount, 0);
  const suppliers = new Set(due.map((e) => e.partyId)).size;
  const from =
    scheduled.length === 1
      ? " từ " + scheduled[0].partyName
      : scheduled.length
        ? " từ " + scheduled.length + " khách"
        : "";
  const summary =
    "Hôm nay hẹn thu " +
    formatVnd(collectTotal) +
    from +
    ", cần trả " +
    formatVnd(payTotal) +
    (suppliers
      ? " cho " + suppliers + " nhà cung cấp đến hoặc quá hạn"
      : " đến hoặc quá hạn") +
    "." +
    (selected.length
      ? " Việc đầu tiên: " + selected[0].title + "."
      : " Hôm nay sổ gọn, không có việc gấp.");
  return { items: selected, summary };
}
export function buildTodoCandidates(
  input: TodoInput,
  today: string,
  options: TodoOptions = {},
): TodoItem[] {
  return buildTodoPlan(input, today, options).items;
}
