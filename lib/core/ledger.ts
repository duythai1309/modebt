import type {
  Entry,
  Aging,
  Risk,
  RiskReason,
  Promise_,
  DueItem,
} from "@/lib/contracts";
export type LedgerEntry = Pick<
  Entry,
  "kind" | "amount" | "occurredAt" | "voidedAt"
> &
  Partial<Pick<Entry, "dueDate">>;
const DAY = 86_400_000;
const days = (now: Date, iso: string) =>
  Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / DAY));
const live = (entries: LedgerEntry[]) => entries.filter((e) => !e.voidedAt);
export function balance(entries: LedgerEntry[]): number {
  return live(entries).reduce(
    (n, e) =>
      n + (e.kind === "credit" || e.kind === "purchase" ? e.amount : -e.amount),
    0,
  );
}
export function unpaidCredits(
  entries: LedgerEntry[],
): { occurredAt: string; remaining: number }[] {
  const active = live(entries);
  let paid = active
    .filter((e) => e.kind === "payment")
    .reduce((n, e) => n + e.amount, 0);
  return active
    .filter((e) => e.kind === "credit")
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
    .flatMap((e) => {
      const used = Math.min(paid, e.amount);
      paid -= used;
      return e.amount > used
        ? [{ occurredAt: e.occurredAt, remaining: e.amount - used }]
        : [];
    });
}
export function aging(entries: LedgerEntry[], now: Date): Aging {
  return unpaidCredits(entries).reduce(
    (a, e) => {
      const age = days(now, e.occurredAt);
      a[age <= 7 ? "d0_7" : age <= 30 ? "d8_30" : "d31plus"] += e.remaining;
      return a;
    },
    { d0_7: 0, d8_30: 0, d31plus: 0 },
  );
}
export const oldestUnpaidAt = (entries: LedgerEntry[]) =>
  unpaidCredits(entries)[0]?.occurredAt ?? null;
export function lastPaymentAt(entries: LedgerEntry[]): string | null {
  return (
    live(entries)
      .filter((e) => e.kind === "payment")
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))[0]
      ?.occurredAt ?? null
  );
}
export function riskScore({
  entries,
  promises,
  now,
}: {
  entries: LedgerEntry[];
  promises: Pick<Promise_, "status">[];
  now: Date;
}): Omit<Risk, "explanation"> {
  if (balance(entries) <= 0) return { score: 0, level: "low", reasons: [] };
  const reasons: RiskReason[] = [];
  let score = 0;
  const overdue = days(now, oldestUnpaidAt(entries)!);
  const points = overdue > 30 ? 40 : overdue > 14 ? 25 : overdue > 7 ? 10 : 0;
  if (points) {
    score += points;
    reasons.push({ code: "overdue_days", value: overdue });
  }
  const missed = promises.filter((p) => p.status === "missed").length;
  if (missed) {
    score += Math.min(30, missed * 15);
    reasons.push({ code: "missed_promises", value: missed });
  }
  const growing = [0, 1, 2].every((week) => {
    const end = now.getTime() - week * 7 * DAY;
    const start = end - 7 * DAY;
    return (
      balance(
        entries.filter(
          (e) =>
            Date.parse(e.occurredAt) > start && Date.parse(e.occurredAt) <= end,
        ),
      ) > 0
    );
  });
  if (growing) {
    score += 20;
    reasons.push({ code: "balance_growing", value: 3 });
  }
  const first = live(entries)
    .filter((e) => e.kind === "credit")
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))[0];
  const since = days(now, lastPaymentAt(entries) ?? first.occurredAt);
  if (since > 30) {
    score += 10;
    reasons.push({ code: "no_payment_days", value: since });
  }
  score = Math.min(100, score);
  return {
    score,
    level: score < 40 ? "low" : score < 70 ? "medium" : "high",
    reasons,
  };
}
export function explainRisk(reasons: RiskReason[], name: string): string {
  if (!reasons.length) return `${name} chưa có dấu hiệu rủi ro.`;
  const phrases = reasons.map(
    ({ code, value: v }) =>
      ({
        overdue_days: `có khoản chưa thu đã ${v} ngày`,
        missed_promises: `lỡ hẹn thanh toán ${v} lần`,
        balance_growing: `số chưa thu tăng ${v} tuần liền`,
        no_payment_days: `${v} ngày chưa thanh toán`,
      })[code],
  );
  return `${name} ${phrases.join(", ")}.`;
}

export function dueSchedule(entries: LedgerEntry[], now: Date): DueItem[] {
  const active = live(entries);
  let paid = active
    .filter((e) => e.kind === "payout")
    .reduce((n, e) => n + e.amount, 0);
  const buckets = new Map<string, number>();
  const date = (e: LedgerEntry) =>
    e.dueDate ??
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(
      new Date(e.occurredAt || now),
    );
  for (const e of active
    .filter((e) => e.kind === "purchase")
    .sort(
      (a, b) =>
        date(a).localeCompare(date(b)) ||
        a.occurredAt.localeCompare(b.occurredAt),
    )) {
    const used = Math.min(paid, e.amount);
    paid -= used;
    const remaining = e.amount - used;
    if (remaining)
      buckets.set(date(e), (buckets.get(date(e)) ?? 0) + remaining);
  }
  return [...buckets].map(([dueDate, amount]) => ({ dueDate, amount }));
}
