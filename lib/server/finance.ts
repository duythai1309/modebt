import { requireShop } from "./auth";
import { dbResult } from "./http";
import { GET as reports } from "@/app/api/reports/route";
import type { Reports } from "@/lib/contracts";
import { profit, drawer, cashflow, askBuy } from "@/lib/core/finance";
import { todayVietnam } from "./summaries";
import { rowsFor } from "./store";
import { toPromise } from "./rows";

export async function finance() {
  const ctx = await requireShop();
  const reportResponse = await reports();
  if (!reportResponse.ok) throw new Error("Cannot load reports");
  const report: Reports = await reportResponse.json();
  const today = todayVietnam(new Date());
  const month = today.slice(0, 7);
  const previous = new Date(month + "-01T00:00:00Z");
  previous.setUTCMonth(previous.getUTCMonth() - 1);
  const figures =
    dbResult(
      await ctx.supabase
        .from("monthly_figures")
        .select("*")
        .eq("shop_id", ctx.shop.id)
        .in("month", [month, previous.toISOString().slice(0, 7)]),
    ) ?? [];
  const monthly = profit(
    month,
    figures.find((f) => f.month === month) ?? null,
    figures.find((f) => f.month === previous.toISOString().slice(0, 7)) ?? null,
  );
  const snapshot = dbResult(
    await ctx.supabase
      .from("cash_snapshots")
      .select("*")
      .eq("shop_id", ctx.shop.id)
      .maybeSingle(),
  );
  const cash = drawer(
    Number(snapshot?.cash ?? 0),
    Number(snapshot?.bank ?? 0),
    report.totalPayable,
    report.dueWithin7Days,
    monthly.revenue ? (monthly.profit ?? 0) / monthly.revenue : 0,
    snapshot?.updated_at ?? null,
  );
  const promises = (await rowsFor(ctx.supabase, "promises", ctx.shop.id)).map(
    toPromise,
  );
  const days = cashflow(today, report.payableSchedule, promises);
  return {
    ctx,
    report,
    monthly,
    cash,
    days,
    ask: (question: string) =>
      askBuy(
        question,
        cash.total,
        report.dueWithin7Days,
        report.totalOutstanding,
        days,
      ),
  };
}
