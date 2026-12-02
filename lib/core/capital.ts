import type {
  CapitalKind,
  CapitalSource,
  CapitalSummary,
  UpdateCapital,
} from "@/lib/contracts";
import { formatVnd } from "./format";

export const CAPITAL_KIND_LABEL: Record<CapitalKind, string> = {
  owner: "Vốn tự có",
  bank_loan: "Vay ngân hàng",
  credit_line: "Hạn mức tín dụng",
  family: "Vay người thân",
  supplier_credit: "NCC cho gối đầu",
  other: "Khác",
};

/** Lãi tháng của một dòng: amount × rate% (làm tròn đồng). */
export const sourceInterest = (
  s: Pick<CapitalSource, "amount" | "monthlyRate">,
) => (s.monthlyRate ? Math.round((s.amount * s.monthlyRate) / 100) : 0);

const days = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export type CapitalLedger = {
  cash: number;
  bank: number;
  totalPayable: number;
  totalOutstanding: number;
  dueWithin7Days: number;
  collectWithin7Days: number;
};

/** Mọi con số của ô "Nguồn vốn" — hàm thuần, AI chỉ diễn giải kết quả này. */
export function capitalSummary(
  sources: CapitalSource[],
  ledger: CapitalLedger,
  today: string,
): CapitalSummary {
  const totalCapital = sources.reduce((n, s) => n + s.amount, 0);
  const borrowed = sources
    .filter((s) => s.kind !== "owner")
    .reduce((n, s) => n + s.amount, 0);
  const monthlyInterest = sources.reduce((n, s) => n + sourceInterest(s), 0);
  const ownerShare = totalCapital
    ? Math.round(((totalCapital - borrowed) / totalCapital) * 1000) / 10
    : null;
  const next = sources
    .filter(
      (s) =>
        s.kind !== "owner" && s.dueDate && s.dueDate >= today && s.amount > 0,
    )
    .sort(
      (a, b) => a.dueDate!.localeCompare(b.dueDate!) || b.amount - a.amount,
    )[0];
  const cashOnHand = ledger.cash + ledger.bank;
  const payableCoverage = ledger.totalPayable
    ? Math.round((cashOnHand / ledger.totalPayable) * 100) / 100
    : null;
  const workingCapital =
    cashOnHand + ledger.totalOutstanding - ledger.totalPayable;
  const updatedAt = sources.reduce<string | null>(
    (latest, s) => (!latest || s.updatedAt > latest ? s.updatedAt : latest),
    null,
  );
  const sentence = sources.length
    ? "Tổng vốn " +
      formatVnd(totalCapital) +
      (ownerShare === null ? "" : ", " + Math.round(ownerShare) + "% tự có") +
      (monthlyInterest
        ? ", lãi ước tính " + formatVnd(monthlyInterest) + "/tháng."
        : ", chưa có khoản trả lãi.")
    : "Chưa nhập nguồn vốn — thêm để AI tư vấn chính xác hơn.";
  return {
    sources,
    totalCapital,
    borrowed,
    ownerShare,
    monthlyInterest,
    nextDue: next
      ? {
          id: next.id,
          label: next.label,
          dueDate: next.dueDate!,
          amount: next.amount,
          days: days(today, next.dueDate!),
        }
      : null,
    cashOnHand,
    totalPayable: ledger.totalPayable,
    totalOutstanding: ledger.totalOutstanding,
    payableCoverage,
    workingCapital,
    week: {
      cashOnHand,
      collect: ledger.collectWithin7Days,
      pay: ledger.dueWithin7Days,
      gap: cashOnHand + ledger.collectWithin7Days - ledger.dueWithin7Days,
    },
    updatedAt,
    sentence,
  };
}

/** Câu trả lời "Tuần này có đủ tiền trả nhà cung cấp không?" — số do code tính. */
export function weekCoverSentence(c: CapitalSummary): string {
  const { cashOnHand, collect, pay, gap } = c.week;
  if (!pay) return "7 ngày tới chưa có hạn trả nhà cung cấp.";
  const base =
    "Tiền đang có " +
    formatVnd(cashOnHand) +
    (collect ? " cộng khách hẹn trả " + formatVnd(collect) : "") +
    ", cần trả " +
    formatVnd(pay) +
    " trong 7 ngày tới";
  return gap >= 0
    ? base + " — đủ, còn dư " + formatVnd(gap) + "."
    : base + " — còn thiếu " + formatVnd(-gap) + ".";
}

/** Dòng DB -> CapitalSource */
export function toCapitalSource(r: {
  id: string;
  kind: string;
  label: string;
  amount: number | string;
  monthly_rate: number | string | null;
  due_date: string | null;
  note: string | null;
  updated_at: string;
}): CapitalSource {
  return {
    id: r.id,
    kind: r.kind as CapitalKind,
    label: r.label,
    amount: Number(r.amount),
    monthlyRate: r.monthly_rate === null ? null : Number(r.monthly_rate),
    dueDate: r.due_date,
    note: r.note,
    updatedAt: r.updated_at,
  };
}

// ---- Nguồn vốn đơn giản (1 ô nhập) ----
export const CAPITAL_LABEL = "Vốn đang có";
const MAX_CAPITAL = 10_000_000_000;

/**
 * Một số "vốn đang có" → danh sách nguồn gửi PUT /api/capital: đúng 1 nguồn
 * "owner" (0đ thì danh sách rỗng = xoá). Không cần migration; get_capital vẫn
 * đọc cùng bảng capital_sources.
 */
export function capitalSources(amount: number): UpdateCapital["sources"] {
  return amount > 0
    ? [
        {
          kind: "owner",
          label: CAPITAL_LABEL,
          amount,
          monthlyRate: null,
          dueDate: null,
          note: null,
        },
      ]
    : [];
}

/** Đọc ô nhập ("50.000.000"): số tiền hoặc lỗi. Ô trống = 0 (xoá vốn). */
export function parseCapitalInput(
  raw: string,
): { amount: number } | { error: string } {
  const digits = raw.replace(/\D/g, "");
  const amount = digits ? Number(digits) : 0;
  if (!Number.isSafeInteger(amount) || amount > MAX_CAPITAL)
    return { error: "Số tiền tối đa 10 tỷ" };
  return { amount };
}
