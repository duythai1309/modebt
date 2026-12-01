import { cashRow } from "@/lib/server/ledger-write";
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
      .upsert(cashRow(ctx.shop.id, values)),
  );
  return (await finance()).cash;
});
