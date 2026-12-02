import { buildCalendar, shiftDay } from "@/lib/core/calendar";
import { todoWeek, type TodoInput } from "@/lib/core/todos";
import { loadDashboard } from "./dashboard";
import { dbResult } from "./http";
import { loadCapital } from "./capital";
import type { ShopContext } from "./store";

export async function loadTodoInput(
  ctx: ShopContext,
  today: string,
): Promise<TodoInput> {
  const [data, snapshot, incoming] = await Promise.all([
    loadDashboard(ctx),
    ctx.supabase
      .from("cash_snapshots")
      .select("cash,bank,updated_at")
      .eq("shop_id", ctx.shop.id)
      .maybeSingle(),
    ctx.supabase
      .from("incoming_payments")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", ctx.shop.id)
      .eq("status", "pending"),
  ]);
  const cash = dbResult(snapshot);
  dbResult(incoming);
  const capital = await loadCapital(ctx, data.reports);
  const customers = data.customers.filter((c) => c.role === "customer");
  const calendar = buildCalendar({
    from: today,
    to: shiftDay(today, 6),
    today,
    customers,
    promises: data.promises,
    payableSchedule: data.reports.payableSchedule,
  });
  return {
    events: [...calendar.overdue, ...calendar.events],
    customers: customers.map(({ id, name, balance, risk }) => ({
      id,
      name,
      balance,
      risk: { level: risk.level },
    })),
    openCustomerIds: data.promises
      .filter((p) => p.status === "open")
      .map((p) => p.customerId),
    cash: {
      total: Number(cash?.cash ?? 0) + Number(cash?.bank ?? 0),
      updatedAt: cash?.updated_at ?? null,
    },
    pendingCount: incoming.count ?? 0,
    weekly: todoWeek(data.entries, today),
    capital: {
      sources: capital.sources,
      payableCoverage: capital.payableCoverage,
      cashOnHand: capital.cashOnHand,
      totalPayable: capital.totalPayable,
    },
  };
}
