import type { CustomerSummary, Entry, Promise_ } from "@/lib/contracts";
export type LedgerDetail = {
  customer: CustomerSummary;
  entries: Entry[];
  promises: Promise_[];
};
export function collectionPriority(details: LedgerDetail[], now = new Date()) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(now);
  return details
    .filter((d) => d.customer.balance > 0)
    .map((d) => {
      const missed = d.promises.filter((p) => p.status === "missed").length;
      const due = d.promises.filter(
        (p) => p.status === "open" && p.dueDate <= today,
      );
      const oldest = d.customer.oldestUnpaidAt;
      const days = oldest
        ? Math.max(
            0,
            Math.floor((now.getTime() - Date.parse(oldest)) / 86400000),
          )
        : 0;
      const tier =
        missed || due.length ? 0 : d.customer.risk.level === "high" ? 1 : 2;
      const reason = missed
        ? `Lỡ hẹn ${missed} lần`
        : due.length
          ? "Đến hẹn trả tiền"
          : `Chưa thu ${days} ngày`;
      return { customer: d.customer, reason, tier, days, missed };
    })
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        b.missed - a.missed ||
        b.days - a.days ||
        b.customer.risk.score - a.customer.risk.score,
    )
    .slice(0, 3);
}
