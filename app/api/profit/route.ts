import { UpdateProfit } from "@/lib/contracts";
import { finance } from "@/lib/server/finance";
import { profit } from "@/lib/core/finance";
import { route, dbResult, HttpError } from "@/lib/server/http";
import { requireShop } from "@/lib/server/auth";
export const GET = route(async (request: Request) => {
  const month = new URL(request.url).searchParams.get("month");
  if (!month) return (await finance()).monthly;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError(400);
  const ctx = await requireShop();
  const prev = new Date(month + "-01T00:00:00Z");
  prev.setUTCMonth(prev.getUTCMonth() - 1);
  const rows =
    dbResult(
      await ctx.supabase
        .from("monthly_figures")
        .select("*")
        .eq("shop_id", ctx.shop.id)
        .in("month", [month, prev.toISOString().slice(0, 7)]),
    ) ?? [];
  return profit(
    month,
    rows.find((r) => r.month === month) ?? null,
    rows.find((r) => r.month === prev.toISOString().slice(0, 7)) ?? null,
  );
});
export const PUT = route(async (request: Request) => {
  const ctx = await requireShop();
  const values = UpdateProfit.parse(await request.json());
  dbResult(
    await ctx.supabase
      .from("monthly_figures")
      .upsert(
        { shop_id: ctx.shop.id, ...values },
        { onConflict: "shop_id,month" },
      ),
  );
  return GET(new Request("http://localhost/api/profit?month=" + values.month));
});
