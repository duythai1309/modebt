import type {
  AskBuyResponse,
  CashDrawer,
  CashflowDay,
  Profit,
  IncomingCandidate,
} from "@/lib/contracts";
import { normalizeVi, parseAmountVi } from "./vi";
import { formatVnd } from "./format";

export function drawer(
  cash: number,
  bank: number,
  payable: number,
  due: number,
  netMargin: number, // month profit / revenue; share of the free money that is profit
  updatedAt: string | null,
): CashDrawer {
  const total = cash + bank;
  const reserveForSuppliers = Math.min(total, Math.max(0, payable));
  const free = total - reserveForSuppliers;
  const margin = Number.isFinite(netMargin) ? Math.min(1, Math.max(0, netMargin)) : 0;
  const profitEstimate = Math.min(free, Math.round((free * margin) / 1000) * 1000);
  return {
    cash,
    bank,
    total,
    reserveForSuppliers,
    dueWithin7Days: due,
    profitEstimate,
    capital: total - reserveForSuppliers - profitEstimate,
    shortfall: Math.max(0, payable - total),
    updatedAt,
    sentence: `Tiền đang có ${formatVnd(total)}, dành ${formatVnd(reserveForSuppliers)} trả nhà cung cấp.`,
  };
}
type Figures = { revenue: number; cogs: number; expenses: number };
export function profit(
  month: string,
  figures: Figures | null,
  previous: Figures | null,
): Profit {
  const value = figures
    ? figures.revenue - figures.cogs - figures.expenses
    : null;
  return {
    month,
    revenue: figures?.revenue ?? null,
    cogs: figures?.cogs ?? null,
    expenses: figures?.expenses ?? null,
    profit: value,
    previousProfit: previous
      ? previous.revenue - previous.cogs - previous.expenses
      : null,
    sentence:
      value === null
        ? `Chưa có số liệu tháng ${Number(month.slice(5))}`
        : `Tháng ${Number(month.slice(5))} tiệm ${value < 0 ? "lỗ" : "lời"} khoảng ${formatVnd(Math.abs(value))}`,
  };
}
export function cashflow(
  today: string,
  dues: { dueDate: string; amount: number }[],
  promises: { dueDate: string; amount: number; status: string }[],
): CashflowDay[] {
  return Array.from({ length: 14 }, (_, i) => {
    const date = new Date(Date.parse(today + "T00:00:00Z") + i * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      date,
      outflow: dues
        .filter((d) => d.dueDate === date)
        .reduce((s, d) => s + d.amount, 0),
      inflow: promises
        .filter((p) => p.dueDate === date && p.status === "open")
        .reduce((s, p) => s + p.amount, 0),
    };
  });
}
export function askBuy(
  question: string,
  total: number,
  due: number,
  outstanding: number,
  days: CashflowDay[],
): AskBuyResponse {
  const requestedAmount = parseAmountVi(question);
  const available = Math.max(0, total - due);
  // Include a conservative portion of outstanding funds and mark collection as conditional.
  const capacity =
    Math.floor((available + Math.min(outstanding, available) * 0.35) / 100000) *
    100000;
  const suggestedAmount =
    requestedAmount === null ? null : Math.min(requestedAmount, capacity);
  const verdict =
    requestedAmount === null || suggestedAmount === 0
      ? "no"
      : suggestedAmount === requestedAmount
        ? "yes"
        : "partial";
  return {
    verdict,
    requestedAmount,
    suggestedAmount,
    headline:
      verdict === "yes"
        ? "Có thể cân nhắc khoản nhập này"
        : verdict === "partial"
          ? "Chưa nên nhập đủ ngay"
          : "Chưa đủ dữ liệu hoặc tiền để nhập",
    reasons: [
      `Tiền đang có ${formatVnd(total)}.`,
      `Cần giữ ${formatVnd(due)} trả trong 7 ngày.`,
      `Khách chưa thanh toán ${formatVnd(outstanding)}. Khoản gợi ý ước tính phụ thuộc việc thu được tiền khách trước khi nhập.`,
    ],
    cashflow: days,
    paylaterSuggested:
      verdict !== "yes" &&
      requestedAmount !== null &&
      requestedAmount > (suggestedAmount ?? 0),
    usedAi: false,
  };
}
export function matchIncoming(
  amount: number,
  memo: string,
  customers: { id: string; name: string; balance: number; role: string }[],
) {
  const words = normalizeVi(memo)
    .split(/\W+/)
    .filter(
      (w) =>
        w.length > 2 &&
        !["chuyen", "khoan", "tien", "thanh", "toan"].includes(w),
    );
  const candidates: IncomingCandidate[] = customers
    .filter((c) => c.role === "customer" && c.balance > 0)
    .map((c) => {
      const n = normalizeVi(c.name);
      const shared = words.filter((w) => n.split(" ").includes(w)).length;
      const score =
        shared >= 2
          ? 0.9
          : shared === 1
            ? 0.6
            : c.balance === amount
              ? 0.4
              : 0.1;
      return { customerId: c.id, name: c.name, balance: c.balance, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return {
    candidates,
    confident:
      !!candidates[0] &&
      candidates[0].score >= 0.8 &&
      candidates[0].score > (candidates[1]?.score ?? 0) &&
      amount <= candidates[0].balance,
  };
}
