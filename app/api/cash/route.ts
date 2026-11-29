import { UpdateCash } from "@/lib/contracts";
import { finance } from "@/lib/server/finance";
import { route, dbResult } from "@/lib/server/http";
import { requireShop } from "@/lib/server/auth";
export const GET = route(async () => (await finance()).cash);
export const PUT = route(async (request: Request) => {
  const ctx = await requireShop();
  const values = UpdateCash.parse(await request.json());
  dbResult(
    await ctx.supabase
      .from("cash_snapshots")
      .upsert({
        shop_id: ctx.shop.id,
        ...values,
        updated_at: new Date().toISOString(),
      }),
  );
  return (await finance()).cash;
});
