import { finance } from "@/lib/server/finance";
import { route } from "@/lib/server/http";
import { rowsFor } from "@/lib/server/store";
import { toEntry } from "@/lib/server/rows";
import { todayVietnam } from "@/lib/server/summaries";
export const GET = route(async () => {
  const f = await finance();
  const date = new Date(todayVietnam(new Date()) + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const weekStart = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() + 6);
  const weekEnd = date.toISOString().slice(0, 10);
  const es = (await rowsFor(f.ctx.supabase, "entries", f.ctx.shop.id))
    .map(toEntry)
    .filter(
      (e) =>
        !e.voidedAt &&
        todayVietnam(new Date(e.occurredAt)) >= weekStart &&
        todayVietnam(new Date(e.occurredAt)) <= weekEnd,
    );
  const sum = (kind: string) =>
    es.filter((e) => e.kind === kind).reduce((n, e) => n + e.amount, 0);
  return {
    weekStart,
    weekEnd,
    collected: sum("payment"),
    newCredit: sum("credit"),
    paidSuppliers: sum("payout"),
    collectFirst: f.report.collectFirst.slice(0, 3),
    dueSoon: f.report.payableSchedule.filter(
      (d) => d.dueDate <= f.days[7].date,
    ),
    attention: f.report.collectFirst
      .filter((c) => c.risk.level === "high")
      .map((c) => ({
        customerId: c.id,
        name: c.name,
        text: c.risk.explanation,
      })),
  };
});
