import type { CapitalSummary, Reports, UpdateCapital } from "@/lib/contracts";
import { calendarToday } from "@/lib/core/calendar";
import { capitalSummary, toCapitalSource } from "@/lib/core/capital";
import { dbResult } from "./http";
import type { ShopContext } from "./store";

type LedgerReport = Pick<
  Reports,
  "totalPayable" | "totalOutstanding" | "dueWithin7Days" | "collectWithin7Days"
>;

/** Nguồn vốn + ngăn kéo + sổ -> CapitalSummary (mọi số do lib/core/capital.ts tính). */
export async function loadCapital(
  ctx: ShopContext,
  report: LedgerReport,
  now = new Date(),
): Promise<CapitalSummary> {
  const [rows, snapshot] = await Promise.all([
    ctx.supabase
      .from("capital_sources")
      .select("id,kind,label,amount,monthly_rate,due_date,note,updated_at")
      .eq("shop_id", ctx.shop.id)
      .order("position"),
    ctx.supabase
      .from("cash_snapshots")
      .select("cash,bank")
      .eq("shop_id", ctx.shop.id)
      .maybeSingle(),
  ]);
  const cash = dbResult(snapshot);
  return capitalSummary(
    (dbResult(rows) ?? []).map(toCapitalSource),
    {
      cash: Number(cash?.cash ?? 0),
      bank: Number(cash?.bank ?? 0),
      totalPayable: report.totalPayable,
      totalOutstanding: report.totalOutstanding,
      dueWithin7Days: report.dueWithin7Days,
      collectWithin7Days: report.collectWithin7Days,
    },
    calendarToday(now),
  );
}

export async function saveCapital(ctx: ShopContext, body: UpdateCapital) {
  dbResult(
    await ctx.supabase.rpc("replace_capital_sources", {
      sid: ctx.shop.id,
      lines: body.sources.map((s) => ({
        id: s.id ?? null,
        kind: s.kind,
        label: s.label,
        amount: s.amount,
        monthly_rate: s.monthlyRate,
        due_date: s.dueDate,
        note: s.note,
      })),
    }),
  );
}
