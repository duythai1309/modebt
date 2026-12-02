import { z } from "zod";
import type {
  AgentPlan,
  AgentResponse,
  CodeSkillName,
  CustomerSummary,
  Entry,
  Promise_,
  CalendarEvent,
  ProposedAction,
} from "../../contracts";
import { EntryKind } from "../../contracts";
import { calendarToday, shiftDay } from "../calendar";
import { formatVnd } from "../format";
import { profit } from "../finance";
import { normalizeVi, stripHonorific, parseAmountVi } from "../vi";
export type SkillContext = {
  now: string;
  parties: CustomerSummary[];
  entries?: Entry[];
  promises?: Promise_[];
  events?: CalendarEvent[];
  cash?: { cash: number; bank: number };
  viewer?: boolean;
  figures?: {
    month: string;
    revenue: number;
    cogs: number;
    expenses: number;
  }[];
};
export const codeNames = [
  "collect_priority",
  "supplier_payment_plan",
  "end_of_day_close",
] as const;
export const promptNames = [
  "reconcile_party",
  "business_advice",
  "ledger_cleanup",
] as const;
const money = z.number().int().min(0).max(10_000_000_000);
export const SkillArgs = z.strictObject({
  reserve: money.optional(),
  countedCash: money.optional(),
  createPromises: z.boolean().optional(),
  dueDate: z.iso.date().optional(),
});
const dates = { from: z.iso.date().optional(), to: z.iso.date().optional() };
export const readSchemas = {
  search_entries: z.strictObject({
    partyName: z.string().trim().min(1).max(60).optional(),
    ...dates,
    kind: EntryKind.optional(),
    minAmount: money.optional(),
    limit: z.number().int().min(1).max(30).default(30),
  }),
  get_profit: z.strictObject({
    period: z.enum(["today", "week", "month", "custom"]),
    ...dates,
  }),
  get_aging: z.strictObject({ role: z.enum(["customer", "supplier"]) }),
  rank_parties: z.strictObject({
    role: z.enum(["customer", "supplier"]),
    by: z.enum(["balance", "overdue_days", "risk", "broken_promises"]),
    limit: z.number().int().min(1).max(10).default(10),
  }),
  compare_periods: z.strictObject({
    metric: z.enum(["credit_sales", "collected", "paid", "profit"]),
    period: z.enum(["week", "month"]),
  }),
  cashflow_forecast: z.strictObject({
    days: z.union([z.literal(7), z.literal(14), z.literal(30)]),
  }),
};
export type ReadName = keyof typeof readSchemas;
const response = (
  reply = "Đây là thông tin từ sổ của bạn.",
): AgentResponse => ({
  reply,
  cards: [],
  actions: [],
  suggestions: [],
  toolsUsed: [],
  usedAi: false,
});
const active = (ctx: SkillContext) =>
  (ctx.entries ?? []).filter((e) => !e.voidedAt);
const day = (iso: string) => calendarToday(new Date(iso));
const age = (from: string, to: string) =>
  Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 86400000));
export function periodRange(
  today: string,
  period: string,
  from?: string,
  to?: string,
) {
  const d = new Date(today + "T00:00:00Z");
  const start =
    period === "today"
      ? today
      : period === "week"
        ? shiftDay(today, -((d.getUTCDay() + 6) % 7))
        : today.slice(0, 7) + "-01";
  if (period === "custom" && (!from || !to))
    throw new Error("Bạn chọn ngày bắt đầu và kết thúc nhé.");
  const range = { from: from ?? start, to: to ?? today };
  if (range.from > range.to)
    throw new Error("Ngày bắt đầu phải trước ngày kết thúc.");
  return range;
}
function profitFor(ctx: SkillContext, from: string, to: string) {
  // Monthly figures cannot be prorated into fictitious daily revenue/COGS.
  const last = new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7), 0))
    .toISOString()
    .slice(0, 10);
  const month = from.slice(0, 7);
  const f =
    from.endsWith("-01") && to === last
      ? ctx.figures?.find((f) => f.month === month)
      : undefined;
  return profit(month, f ?? null, null);
}
export function readTool(
  name: ReadName,
  raw: unknown,
  ctx: SkillContext,
): AgentResponse {
  const r = response();
  r.toolsUsed = [name];
  const today = calendarToday(new Date(ctx.now));
  if (name === "search_entries") {
    const a = readSchemas.search_entries.parse(raw);
    if (a.from && a.to && a.from > a.to)
      throw new Error("Khoảng ngày không hợp lệ.");
    const ids = a.partyName
      ? ctx.parties
          .filter((p) =>
            normalizeVi(p.name).includes(normalizeVi(a.partyName!)),
          )
          .map((p) => p.id)
      : null;
    const items = active(ctx)
      .filter(
        (e) =>
          (!ids || ids.includes(e.customerId)) &&
          (!a.from || day(e.occurredAt) >= a.from) &&
          (!a.to || day(e.occurredAt) <= a.to) &&
          (!a.kind || e.kind === a.kind) &&
          e.amount >= (a.minAmount ?? 0),
      )
      .sort(
        (a, b) =>
          b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id),
      )
      .slice(0, a.limit);
    r.cards = [
      {
        type: "entries",
        title: "Giao dịch theo bộ lọc",
        items,
        issues: entryIssues(items),
        parties: ctx.parties.map(({ id, name }) => ({ id, name })),
      },
    ];
  } else if (name === "get_aging") {
    const { role } = readSchemas.get_aging.parse(raw);
    const buckets = ["0–7 ngày", "8–30 ngày", "31–60 ngày", ">60 ngày"].map(
      (label) => ({ label, amount: 0 }),
    );
    for (const p of ctx.parties.filter((p) => p.role === role)) {
      // FIFO offsets settlements; age only the remaining portion of each charge.
      const rows = active(ctx)
        .filter((e) => e.customerId === p.id)
        .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
      let paid = rows
        .filter((e) => e.kind === (role === "customer" ? "payment" : "payout"))
        .reduce((s, e) => s + e.amount, 0);
      for (const e of rows.filter(
        (e) => e.kind === (role === "customer" ? "credit" : "purchase"),
      )) {
        const offset = Math.min(paid, e.amount);
        paid -= offset;
        const n = age(day(e.occurredAt), today);
        buckets[n <= 7 ? 0 : n <= 30 ? 1 : n <= 60 ? 2 : 3].amount +=
          e.amount - offset;
      }
    }
    r.cards = [{ type: "aging", role, buckets }];
  } else if (name === "rank_parties") {
    const a = readSchemas.rank_parties.parse(raw);
    const score = (p: CustomerSummary) =>
      a.by === "balance"
        ? p.balance
        : a.by === "risk"
          ? (p.risk?.score ?? 0)
          : a.by === "broken_promises"
            ? (ctx.promises ?? []).filter(
                (x) => x.customerId === p.id && x.status === "missed",
              ).length
            : Math.max(
                0,
                ...(ctx.events ?? [])
                  .filter((e) => e.partyId === p.id && e.date < today)
                  .map((e) => age(e.date, today)),
              );
    r.cards = [
      {
        type: "ranking",
        title: "Xếp hạng đối tác",
        role: a.role,
        items: ctx.parties
          .filter((p) => p.role === a.role && p.balance > 0)
          .sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))
          .slice(0, a.limit)
          .map((p) => ({
            partyId: p.id,
            name: p.name,
            amount: p.balance,
            reason:
              a.by === "balance"
                ? `Chưa thanh toán ${formatVnd(p.balance)}`
                : a.by === "risk"
                  ? `Điểm rủi ro ${score(p)}`
                  : a.by === "broken_promises"
                    ? `Lỡ hẹn ${score(p)} lần`
                    : `Quá hẹn ${score(p)} ngày`,
          })),
      },
    ];
  } else if (name === "cashflow_forecast") {
    const { days } = readSchemas.cashflow_forecast.parse(raw);
    const opening = (ctx.cash?.cash ?? 0) + (ctx.cash?.bank ?? 0);
    let closing = opening;
    r.cards = [
      {
        type: "forecast",
        opening,
        days: Array.from({ length: days }, (_, i) => {
          const date = shiftDay(today, i);
          const events = (ctx.events ?? []).filter(
            (e) => e.date === date || (i === 0 && e.date < today),
          );
          const inflow = events
              .filter((e) => e.kind === "collect")
              .reduce((s, e) => s + e.amount, 0),
            outflow = events
              .filter((e) => e.kind === "pay")
              .reduce((s, e) => s + e.amount, 0);
          closing += inflow - outflow;
          return { date, inflow, outflow, closing };
        }),
      },
    ];
    r.reply =
      "Dự thu theo lời hẹn, chưa phải tiền chắc chắn nhận được. Khoản quá hạn được đưa vào hôm nay.";
  } else if (name === "get_profit") {
    const a = readSchemas.get_profit.parse(raw);
    const range = periodRange(today, a.period, a.from, a.to);
    if (a.period === "month" && !a.to)
      range.to = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0))
        .toISOString()
        .slice(0, 10);
    const f = profitFor(ctx, range.from, range.to);
    r.cards = [
      {
        type: "totals",
        title: `Lời lỗ ${range.from} – ${range.to}`,
        rows:
          f.profit === null
            ? []
            : [
                { label: "Doanh thu", amount: f.revenue! },
                { label: "Giá vốn", amount: f.cogs!, tone: "out" },
                { label: "Lời sau chi phí", amount: f.profit, tone: "in" },
              ],
      },
    ];
    if (f.profit === null)
      r.reply =
        "Chưa có doanh thu, giá vốn và chi phí cho đúng kỳ này. Sổ hiện chỉ lưu tổng lời lỗ theo tháng, mình không chia đều hoặc đoán số ngày.";
  } else {
    const a = readSchemas.compare_periods.parse(raw);
    const current = periodRange(today, a.period);
    let previousFrom: string, previousTo: string;
    if (a.period === "week") {
      previousFrom = shiftDay(current.from, -7);
      previousTo = shiftDay(current.to, -7);
    } else {
      const d = new Date(current.from + "T00:00:00Z");
      d.setUTCMonth(d.getUTCMonth() - 1);
      previousFrom = d.toISOString().slice(0, 10);
      const last = new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
      ).getUTCDate();
      previousTo =
        previousFrom.slice(0, 8) +
        String(Math.min(last, +today.slice(8))).padStart(2, "0");
    }
    if (a.metric === "profit" && a.period === "month") {
      current.to = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0))
        .toISOString()
        .slice(0, 10);
      previousTo = new Date(
        Date.UTC(+previousFrom.slice(0, 4), +previousFrom.slice(5, 7), 0),
      )
        .toISOString()
        .slice(0, 10);
    }
    const measure = (from: string, to: string) =>
      a.metric === "profit"
        ? profitFor(ctx, from, to).profit
        : active(ctx)
            .filter(
              (e) =>
                day(e.occurredAt) >= from &&
                day(e.occurredAt) <= to &&
                e.kind ===
                  (
                    {
                      credit_sales: "credit",
                      collected: "payment",
                      paid: "payout",
                    } as const
                  )[a.metric as "credit_sales" | "collected" | "paid"],
            )
            .reduce((s, e) => s + e.amount, 0);
    const value = measure(current.from, current.to),
      previous = measure(previousFrom, previousTo);
    r.cards = [
      {
        type: "compare",
        title:
          a.metric === "profit" && a.period === "month"
            ? "Lời lỗ theo tổng tháng đã nhập"
            : `So sánh ${a.period === "week" ? "tuần" : "tháng"} đến cùng ngày`,
        current: value,
        previous,
        delta: value === null || previous === null ? null : value - previous,
        from: current.from,
        to: current.to,
      },
    ];
    if (value === null || previous === null)
      r.reply =
        "Chưa có lời lỗ đúng kỳ để so sánh; mình không ước tính từ tổng tháng.";
  }
  return r;
}
export function action(
  ctx: SkillContext,
  value: Partial<ProposedAction> & Pick<ProposedAction, "kind" | "title">,
): ProposedAction {
  return {
    id: "draft",
    lines: [],
    warnings: [],
    candidates: [],
    expiresAt: new Date(Date.parse(ctx.now) + 900000).toISOString(),
    ...value,
  };
}
export function plan(
  ctx: SkillContext,
  skill: AgentPlan["skill"],
  title: string,
  items: ProposedAction[],
  totals?: AgentPlan["totals"],
): AgentPlan {
  return {
    id: "draft-plan",
    title,
    skill,
    items: items
      .slice(0, 10)
      .map((a, i) => ({ ...a, id: `draft-${i}`, checked: true })),
    totals,
    expiresAt: new Date(Date.parse(ctx.now) + 900000).toISOString(),
  };
}
export function runCodeSkill(
  name: CodeSkillName,
  raw: unknown,
  ctx: SkillContext,
): AgentResponse {
  const args = SkillArgs.parse(raw),
    r = response("Mình đã chuẩn bị kế hoạch, bạn kiểm tra rồi xác nhận nhé.");
  r.toolsUsed = ["run_skill"];
  const today = calendarToday(new Date(ctx.now));
  if (name === "collect_priority") {
    const score = (p: CustomerSummary) => {
      const events = (ctx.events ?? []).filter(
        (e) => e.partyId === p.id && e.kind === "collect" && e.date <= today,
      );
      const late = Math.max(0, ...events.map((e) => age(e.date, today)));
      const missed = (ctx.promises ?? []).filter(
        (x) => x.customerId === p.id && x.status === "missed",
      ).length;
      return { due: events.length > 0, late, missed };
    };
    const ranked = ctx.parties
      .filter((p) => p.role === "customer" && p.balance > 0)
      .sort((a, b) => {
        const x = score(a),
          y = score(b);
        return (
          Number(y.due) - Number(x.due) ||
          y.late - x.late ||
          b.balance - a.balance ||
          y.missed - x.missed ||
          a.id.localeCompare(b.id)
        );
      })
      .slice(0, 10);
    r.cards = [
      {
        type: "ranking",
        title: "Nên thu trước",
        role: "customer",
        items: ranked.map((p) => ({
          partyId: p.id,
          name: p.name,
          amount: p.balance,
          reason: score(p).due
            ? `${score(p).late ? `Quá hẹn ${score(p).late} ngày` : "Hẹn hôm nay"}${score(p).missed ? `; lỡ hẹn ${score(p).missed} lần` : ""}`
            : `Chưa có hẹn đến hạn; còn ${formatVnd(p.balance)}`,
        })),
      },
    ];
    if (args.createPromises && !args.dueDate && !ctx.viewer) {
      r.reply = "Bạn muốn hẹn khách thanh toán ngày nào?";
      return r;
    }
    if (args.createPromises && !ctx.viewer)
      r.cards.push({
        type: "plan",
        plan: plan(
          ctx,
          name,
          "Lời hẹn thu tiền",
          ranked.map((p) =>
            action(ctx, {
              kind: "promise",
              title: `Hẹn ${p.name}`,
              promise: {
                customerId: p.id,
                customerName: p.name,
                amount: p.balance,
                dueDate: args.dueDate ?? today,
              },
            }),
          ),
        ),
      });
    r.reply = ranked.length
      ? "Mình xếp khách đến hoặc quá hẹn lên trước. Bạn xem danh sách để chọn người cần thu nhé."
      : "Hiện không có khoản cần thu.";
  } else if (name === "supplier_payment_plan") {
    const total = (ctx.cash?.cash ?? 0) + (ctx.cash?.bank ?? 0),
      available = Math.max(0, total - (args.reserve ?? 0));
    let remaining = available;
    const dues = (ctx.events ?? [])
      .filter((e) => e.kind === "pay" && e.date <= shiftDay(today, 30))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || a.partyId.localeCompare(b.partyId),
      );
    const spent = new Map<string, number>();
    const items: ProposedAction[] = [];
    let required = 0;
    for (const due of dues) {
      const p = ctx.parties.find(
        (p) => p.id === due.partyId && p.role === "supplier",
      );
      if (!p) continue;
      const amount = Math.min(
        due.amount,
        Math.max(0, p.balance - (spent.get(p.id) ?? 0)),
      );
      spent.set(p.id, (spent.get(p.id) ?? 0) + amount);
      required += amount;
      const pay = Math.min(amount, remaining);
      if (pay > 0 && items.length < 10) {
        remaining -= pay;
        items.push(
          action(ctx, {
            kind: "entry",
            title: `Trả ${p.name} ${formatVnd(pay)}`,
            lines: [{ label: "Hạn trả", value: due.date }],
            entry: {
              partyId: p.id,
              partyName: p.name,
              role: "supplier",
              kind: "payout",
              amount: pay,
              note: "Theo kế hoạch trả nhà cung cấp",
              dueDate: null,
            },
          }),
        );
      }
    }
    const allocated = available - remaining;
    r.cards = [
      {
        type: "plan",
        plan: plan(
          ctx,
          name,
          "Kế hoạch trả nhà cung cấp",
          ctx.viewer ? [] : items,
          {
            allocated: ctx.viewer ? 0 : allocated,
            shortfall: required - (ctx.viewer ? 0 : allocated),
            available,
          },
        ),
      },
    ];
    const shortfall = required - allocated;
    const intro =
      total > 0
        ? `Bạn đang có ${formatVnd(total)}`
        : "Sổ chưa ghi nhận tiền có thể dùng để trả";
    const reserve = args.reserve
      ? ` Kế hoạch chừa ${formatVnd(args.reserve)} theo yêu cầu của bạn.`
      : "";
    if (!required)
      r.reply =
        "Hiện không có khoản trả nhà cung cấp đến hạn trong 30 ngày tới.";
    else if (ctx.viewer)
      r.reply = `${intro}. Bạn chỉ có quyền xem sổ; nhờ chủ cửa hàng xác nhận khoản trả nhé.`;
    else {
      r.reply =
        shortfall > 0
          ? `${intro}.${reserve} Còn thiếu ${formatVnd(shortfall)} để trả hết.`
          : reserve
            ? `${intro}.${reserve} Phần còn lại đủ trả ${items.length} khoản đến hoặc sắp đến hạn.`
            : `${intro}, đủ trả ${items.length} khoản đến hoặc sắp đến hạn.`;
      if (items.length)
        r.reply += " Bạn bỏ tích khoản chưa muốn trả rồi bấm Xác nhận nhé.";
    }
  } else {
    const entries = active(ctx).filter((e) => day(e.occurredAt) === today);
    r.reply = entries.length
      ? "Đây là tổng kết hôm nay. Bạn kiểm tra các khoản trong sổ nhé."
      : "Hôm nay chưa có giao dịch nào.";
    const sums = (kind: Entry["kind"]) =>
      entries.filter((e) => e.kind === kind).reduce((s, e) => s + e.amount, 0);
    r.cards = [
      {
        type: "totals",
        title: "Chốt sổ hôm nay",
        rows: (
          [
            { label: "Bán chịu", amount: sums("credit"), tone: "in" },
            { label: "Đã thu", amount: sums("payment"), tone: "in" },
            { label: "Đã trả", amount: sums("payout"), tone: "out" },
            { label: "Nhập hàng", amount: sums("purchase"), tone: "out" },
          ] as const
        ).map((x) => ({ ...x })),
      },
    ];
    const duplicate = duplicateEntries(entries);
    if (duplicate.length)
      r.cards.push({
        type: "entries",
        title: "Giao dịch nghi trùng — chưa tự hủy",
        items: duplicate,
        parties: ctx.parties,
      });
    if (args.countedCash !== undefined) {
      const diff = args.countedCash - (ctx.cash?.cash ?? 0);
      r.reply = diff
        ? "Mình đã đối chiếu tiền mặt bạn đếm với lần cập nhật gần nhất. Bạn kiểm tra phần chênh lệch nhé."
        : "Tiền mặt bạn đếm khớp với lần cập nhật gần nhất.";
      if (!ctx.viewer)
        r.reply +=
          " Bạn kiểm tra rồi bấm Xác nhận nếu muốn cập nhật số tiền này nhé.";
      r.cards.push({
        type: "totals",
        title:
          "Đối chiếu tiền mặt với lần cập nhật gần nhất (chưa phân loại kênh thu/chi)",
        rows: [{ label: "Chênh lệch", amount: diff }],
      });
      if (!ctx.viewer)
        r.cards.push({
          type: "plan",
          plan: plan(ctx, name, "Cập nhật tiền mặt đã đếm", [
            action(ctx, {
              kind: "cash",
              title: "Cập nhật tiền mặt",
              cash: { cash: args.countedCash, bank: ctx.cash?.bank ?? 0 },
            }),
          ]),
        });
    }
  }
  return r;
}
export function duplicateEntries(entries: Entry[]) {
  const sorted = [...entries]
    .filter((e) => !e.voidedAt)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  return sorted.filter((e, i) =>
    sorted
      .slice(0, i)
      .some(
        (p) =>
          p.customerId === e.customerId &&
          p.amount === e.amount &&
          p.kind === e.kind &&
          Date.parse(e.occurredAt) - Date.parse(p.occurredAt) <= 600000,
      ),
  );
}
export function round14Intent(text: string):
  | {
      name:
        | CodeSkillName
        | "reconcile_party"
        | "business_advice"
        | "ledger_cleanup";
    }
  | { tool: ReadName; args: unknown }
  | null {
  const q = normalizeVi(text);
  if (/ke hoach tra|lap.*tra.*(ncc|nha cung cap)/.test(q))
    return { name: "supplier_payment_plan" };
  if (/thu ai truoc|uu tien thu/.test(q)) return { name: "collect_priority" };
  if (/chot so|cuoi ngay/.test(q)) return { name: "end_of_day_close" };
  if (/doi chieu.*(voi|khach|ncc)/.test(q)) return { name: "reconcile_party" };
  if (/don so|trung.*giao dich/.test(q)) return { name: "ledger_cleanup" };
  if (/tuan toi|nen nhap them|tu van kinh doanh/.test(q))
    return { name: "business_advice" };
  if (/giao dich|tim khoan/.test(q) && !/huy|ghi|tra |nhap /.test(q))
    return { tool: "search_entries", args: {} };
  if (/loi lo|loi bao nhieu|loi nhuan/.test(q))
    return { tool: "get_profit", args: { period: "month" } };
  if (/tuoi khoan|aging|ton dong/.test(q))
    return {
      tool: "get_aging",
      args: { role: /ncc|nha cung cap/.test(q) ? "supplier" : "customer" },
    };
  if (/xep hang|khach nao.*nhieu/.test(q))
    return { tool: "rank_parties", args: { role: "customer", by: "balance" } };
  if (/so sanh/.test(q))
    return {
      tool: "compare_periods",
      args: { metric: "collected", period: "week" },
    };
  if (/du bao|dong tien/.test(q))
    return { tool: "cashflow_forecast", args: { days: 14 } };
  return null;
}
export function mockSkill(
  text: string,
  ctx: SkillContext,
): AgentResponse | null {
  const intent = round14Intent(text);
  if (!intent) return null;
  if ("tool" in intent) return readTool(intent.tool, intent.args, ctx);
  if ((codeNames as readonly string[]).includes(intent.name)) {
    const q = normalizeVi(text),
      args: z.infer<typeof SkillArgs> = {};
    if (intent.name === "end_of_day_close" && /dem|tien mat/.test(q)) {
      const value = parseAmountVi(text);
      if (value !== null) args.countedCash = value;
    }
    if (
      intent.name === "supplier_payment_plan" &&
      /chua|giu lai|du phong/.test(q)
    ) {
      const value = parseAmountVi(text);
      if (value !== null) args.reserve = value;
    }
    if (intent.name === "collect_priority" && /lap.*hen|tao.*hen/.test(q))
      args.createPromises = true;
    if (args.createPromises) {
      const date = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
      if (date && z.iso.date().safeParse(date).success) args.dueDate = date;
      else if (/ngay mai/.test(q))
        args.dueDate = shiftDay(calendarToday(new Date(ctx.now)), 1);
      else if (/hom nay/.test(q))
        args.dueDate = calendarToday(new Date(ctx.now));
    }
    return runCodeSkill(intent.name as CodeSkillName, args, ctx);
  }
  if (intent.name === "business_advice") {
    const r = readTool("cashflow_forecast", { days: 7 }, ctx);
    r.reply =
      "Bạn nên giữ tiền trả các khoản đến hạn theo dự báo. Dự thu còn phụ thuộc khách thanh toán; mình không hứa lợi nhuận hay tư vấn vay.";
    return r;
  }
  if (intent.name === "ledger_cleanup") {
    const r = response(
      "Đây là các dòng nghi trùng hoặc bất thường; bạn chỉ rõ dòng muốn hủy, mình chưa hủy gì.",
    );
    const issues = entryIssues(active(ctx)),
      flagged = new Set(issues.map((i) => i.entryId));
    r.cards = [
      {
        type: "entries",
        title: "Cần đối chiếu",
        items: active(ctx).filter((e) => flagged.has(e.id)),
        issues,
        parties: ctx.parties,
      },
    ];
    return r;
  }
  const matches = ctx.parties.filter(
    (p) =>
      normalizeVi(text).includes(normalizeVi(p.name)) ||
      normalizeVi(text).includes(normalizeVi(stripHonorific(p.name))),
  );
  if (matches.length !== 1)
    return response("Bạn muốn đối chiếu với đối tác nào?");
  const r = readTool("search_entries", { partyName: matches[0].name }, ctx);
  r.cards.unshift({ type: "party", party: matches[0] });
  return r;
}

export function entryIssues(entries: Entry[]) {
  const issues = duplicateEntries(entries).map((e) => ({
    entryId: e.id,
    reason: "Cùng đối tác, loại và số tiền trong 10 phút — nghi trùng",
  }));
  for (const e of entries.filter((e) => !e.voidedAt)) {
    const amounts = entries
      .filter(
        (p) =>
          !p.voidedAt && p.customerId === e.customerId && p.kind === e.kind,
      )
      .map((p) => p.amount)
      .sort((a, b) => a - b);
    if (amounts.length < 3) continue;
    const middle = Math.floor(amounts.length / 2),
      median =
        amounts.length % 2
          ? amounts[middle]
          : (amounts[middle - 1] + amounts[middle]) / 2;
    if (e.amount > median * 5)
      issues.push({
        entryId: e.id,
        reason:
          "Vượt 5 lần trung vị các khoản cùng đối tác/loại — cần đối chiếu",
      });
  }
  return issues;
}
