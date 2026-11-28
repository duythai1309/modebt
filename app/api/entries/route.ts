import { requireShop } from "@/lib/server/auth";
import { route, dbRow } from "@/lib/server/http";
import { CreateEntry } from "@/lib/contracts";
import { requireCustomer } from "@/lib/server/store";
import { toEntry } from "@/lib/server/rows";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const b = CreateEntry.parse(await request.json());
  await requireCustomer(ctx, b.customerId);
  return toEntry(
    dbRow(
      await ctx.supabase
        .from("entries")
        .insert({
          shop_id: ctx.shop.id,
          customer_id: b.customerId,
          kind: b.kind,
          amount: b.amount,
          items: b.items,
          note: b.note,
          occurred_at: b.occurredAt ?? new Date().toISOString(),
          source: b.source,
          created_by: ctx.userId,
        })
        .select("*")
        .single(),
    ),
  );
});
