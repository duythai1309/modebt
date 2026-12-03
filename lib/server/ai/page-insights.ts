import type { AgentRequest } from "@/lib/contracts";
import type { AgentContext } from "@/lib/core/agent-mock";
import { aging, dueSchedule } from "@/lib/core/ledger";
import { buildCalendar, calendarToday } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import { statedNumbers } from "@/lib/core/number-guard";
import { normalizeVi } from "@/lib/core/vi";

export const isPageExplanation = (text: string) =>
  /nghia la gi|co sao khong|dang lo|giai thich|vi sao|tai sao/.test(
    normalizeVi(text),
  );
const pct = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 1000) / 10 : null;
const viPct = (n: number) => String(n).replace(".", ",") + "%";
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
/** All numbers originate in this request's shop-scoped ledger, never in page/window text. */
export function buildPageInsights(req: AgentRequest, ledger: AgentContext) {
  const page = req.pageContext;
  const question = req.messages.at(-1)?.text ?? "";
  if (
    !page ||
    !(
      isPageExplanation(question) ||
      // Asking about a highlighted passage ("đoạn này đúng không?") is an explanation too.
      (!!page.selection &&
        /dung khong|chinh xac|kiem tra|doan nay|cai nay|so nay/.test(normalizeVi(question)))
    ) ||
    ![
      "overview",
      "reports",
      "cashflow",
      "customers",
      "customer",
      "supplier",
      "suppliers",
      "remind",
    ].includes(page.kind)
  )
    return undefined;
  const now = new Date(ledger.now),
    today = calendarToday(now);
  const customers = ledger.parties.filter((p) => p.role === "customer");
  const suppliers = ledger.parties.filter((p) => p.role === "supplier");
  const receivable = sum(customers.map((p) => Math.max(0, p.balance)));
  const payable = sum(suppliers.map((p) => Math.max(0, p.balance)));
  const schedule = suppliers.flatMap((p) =>
    dueSchedule(
      (ledger.entries ?? []).filter((e) => e.customerId === p.id),
      now,
    ).map((d) => ({ ...d, supplierId: p.id, supplierName: p.name })),
  );
  const calendar = ledger.events
    ? null
    : buildCalendar({
        customers: ledger.parties,
        promises: ledger.promises ?? [],
        payableSchedule: schedule,
        today,
        from: today,
        to: today,
      });
  const events = ledger.events ?? [...calendar!.overdue, ...calendar!.events];
  const overdueCollect = sum(
    events
      .filter((e) => e.kind === "collect" && e.status === "overdue")
      .map((e) => e.amount),
  );
  const buckets = customers.reduce(
    (all, p) => {
      const a = aging(
        (ledger.entries ?? []).filter((e) => e.customerId === p.id),
        now,
      );
      return [all[0] + a.d0_7, all[1] + a.d8_30, all[2] + a.d31plus];
    },
    [0, 0, 0],
  );
  const agingTotal = sum(buckets);
  const month = today.slice(0, 7);
  const previousMonth = new Date(
    Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 2, 1),
  )
    .toISOString()
    .slice(0, 7);
  const current = ledger.figures?.find((f) => f.month === month);
  const previous = ledger.figures?.find((f) => f.month === previousMonth);
  const profit = current
    ? {
        month,
        previousMonth,
        current: current.revenue - current.cogs - current.expenses,
        previous: previous
          ? previous.revenue - previous.cogs - previous.expenses
          : null,
        delta: previous
          ? current.revenue -
            current.cogs -
            current.expenses -
            (previous.revenue - previous.cogs - previous.expenses)
          : null,
        percent: null as number | null,
        revenueDelta: previous ? current.revenue - previous.revenue : null,
        cogsDelta: previous ? current.cogs - previous.cogs : null,
        expensesDelta: previous ? current.expenses - previous.expenses : null,
      }
    : null;
  if (
    profit?.previous !== null &&
    profit?.previous !== undefined &&
    profit.delta !== null
  )
    profit.percent = pct(profit.delta, profit.previous);
  const facts = {
    receivable,
    payable,
    net: receivable - payable,
    overdueCollect,
    overduePercent: pct(overdueCollect, receivable),
    aging: ["0–7 ngày", "8–30 ngày", "31 ngày trở lên"].map((label, i) => ({
      label,
      amount: buckets[i],
      percent: pct(buckets[i], agingTotal),
    })),
    profit,
  };
  // Text selects a known metric; its claimed amount never becomes evidence for the guard.
  const selected = page.selection ?? "";
  const topic = normalizeVi(
    selected ||
      page.window?.focus ||
      page.window?.dialog ||
      page.window?.viewport ||
      page.summary,
  );
  const metric = /qua han.*thu|tre hen|tre.*thu/.test(topic)
    ? { name: "Quá hạn thu", amount: overdueCollect }
    : /phai thu|chua thu/.test(topic)
      ? { name: "Phải thu", amount: receivable }
      : /phai tra|can tra/.test(topic)
        ? { name: "Phải trả", amount: payable }
        : null;
  const selectedMoney = statedNumbers(selected).filter(
    (n) => n.kind === "money",
  );
  const selectionMatches =
    metric && selectedMoney.length
      ? selectedMoney.every(
          (n) => n.kind === "money" && n.value === metric.amount,
        )
      : null;
  const selectionNote =
    selectionMatches === true
      ? "Đoạn bạn chọn khớp số liệu hiện tại của sổ. "
      : selectionMatches === false
        ? `Đoạn bạn chọn chưa khớp sổ hiện tại. ${metric!.name} trong sổ là ${formatVnd(metric!.amount)}. `
        : selectedMoney.length
          ? "Chưa xác định được chỉ số của đoạn bạn chọn; mình đối chiếu các số liệu trong sổ trước nhé. "
          : "";
  const overdue = `Quá hạn thu là tiền khách đã đến ngày hẹn nhưng chưa thanh toán: ${formatVnd(overdueCollect)}${facts.overduePercent === null ? ". Hiện không có số phải thu để tính tỷ lệ." : `, chiếm ${viPct(facts.overduePercent)} tổng phải thu.`} ${overdueCollect ? "Bạn nên xem các lời hẹn trễ và ưu tiên thu trước; riêng tỷ lệ này chưa đủ để kết luận mất tiền." : "Hiện chưa có khoản thu nào trễ hẹn trong sổ."}`;
  const totals = `Phải thu là ${formatVnd(receivable)}, phải trả là ${formatVnd(payable)}; chênh lệch ${formatVnd(facts.net)}. Chênh lệch này chưa phải tiền có sẵn để chi.`;
  const old = facts.aging[2];
  const agingLine = `Khoản chưa thu từ 31 ngày trở lên là ${formatVnd(old.amount)}${old.percent === null ? "." : `, chiếm ${viPct(old.percent)} số tiền phân theo tuổi khoản.`}`;
  const profitQuestion =
    /\b(lai|loi|doanh thu|gia von|chi phi)\b/.test(
      normalizeVi(question + " " + topic),
    ) || /lỗ/iu.test(question + " " + topic);
  const change = (n: number) =>
    `${n < 0 ? "giảm" : n > 0 ? "tăng" : "không đổi"}${n ? ` ${formatVnd(Math.abs(n))}` : ""}`;
  const profitLine = !profit
    ? "Chưa có doanh thu, giá vốn và chi phí tháng này để giải thích lời lỗ; mình không đoán từ chữ trên trang."
    : `Theo tổng tháng đã nhập, lãi tháng ${month.slice(5)} là ${formatVnd(profit.current)}. ` +
      (profit.previous === null
        ? "Chưa có số liệu tháng trước để so sánh."
        : `Tháng trước là ${formatVnd(profit.previous)}; ${change(profit.delta!)}${profit.percent === null ? "" : ` (${viPct(Math.abs(profit.percent))})`}. Doanh thu ${change(profit.revenueDelta!)}; giá vốn ${change(profit.cogsDelta!)}; chi phí ${change(profit.expensesDelta!)}. Đây là tổng tháng đã nhập, không phải so cùng số ngày.`);
  const reply =
    selectionNote +
    (profitQuestion
      ? profitLine
      : metric?.name === "Quá hạn thu"
        ? overdue
        : `${totals}\n${overdue}\n${agingLine}`);
  const percentages = [
    facts.overduePercent,
    ...facts.aging.map((a) => a.percent),
    profit?.percent,
  ]
    .filter((p): p is number => p !== null && p !== undefined)
    .flatMap((p) => [Math.abs(p), Math.round(Math.abs(p))]);
  return { facts, reply, selectionMatches, percentages };
}
export function validInsightPercentages(
  text: string,
  insight: NonNullable<ReturnType<typeof buildPageInsights>>,
) {
  return statedNumbers(text).every(
    (n) =>
      n.kind !== "percent" ||
      insight.percentages.some((p) => Math.abs(p - n.value) < 0.0001),
  );
}
export function genericInsightReply(text: string) {
  const s = normalizeVi(text)
    .replace(/[^\p{L}\d ]/gu, "")
    .trim();
  return /^(day la thong tin (tu|trong) so|so lieu lay thang tu so|day la thong tin trong so|minh chua hieu)/.test(
    s,
  );
}
