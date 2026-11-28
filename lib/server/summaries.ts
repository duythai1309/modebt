import type { Customer, CustomerSummary, Promise_ } from "@/lib/contracts";
import {
  balance,
  oldestUnpaidAt,
  lastPaymentAt,
  riskScore,
  explainRisk,
  type LedgerEntry,
} from "@/lib/core/ledger";
export const todayVietnam = (now: Date) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
export function effectivePromises(promises: Promise_[], now: Date): Promise_[] {
  const today = todayVietnam(now);
  return promises.map((p) =>
    p.status === "open" && p.dueDate < today ? { ...p, status: "missed" } : p,
  );
}
export function buildSummaries(
  customers: Customer[],
  entries: (LedgerEntry & { customerId: string })[],
  promises: Pick<Promise_, "status" | "customerId">[],
  now: Date,
): CustomerSummary[] {
  return customers.map((c) => {
    const es = entries.filter((e) => e.customerId === c.id);
    const risk = riskScore({
      entries: es,
      promises: promises.filter((p) => p.customerId === c.id),
      now,
    });
    return {
      ...c,
      balance: balance(es),
      oldestUnpaidAt: oldestUnpaidAt(es),
      lastPaymentAt: lastPaymentAt(es),
      risk: { ...risk, explanation: explainRisk(risk.reasons, c.name) },
    };
  });
}
export function sortSummaries(
  list: CustomerSummary[],
  sort: "balance" | "overdue" | "risk",
): CustomerSummary[] {
  return [...list].sort((a, b) => {
    if (sort === "risk")
      return (
        b.risk.score - a.risk.score ||
        b.balance - a.balance ||
        a.id.localeCompare(b.id)
      );
    if (sort === "overdue")
      return (
        (a.oldestUnpaidAt ? Date.parse(a.oldestUnpaidAt) : Infinity) -
          (b.oldestUnpaidAt ? Date.parse(b.oldestUnpaidAt) : Infinity) ||
        b.balance - a.balance ||
        a.id.localeCompare(b.id)
      );
    return b.balance - a.balance || a.id.localeCompare(b.id);
  });
}
