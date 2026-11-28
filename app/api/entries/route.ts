import { requireShop } from "@/lib/server/auth";
import { route, dbRow } from "@/lib/server/http";
import { CreateEntry } from "@/lib/contracts";
import { requireCustomer, validateEntryRole } from "@/lib/server/store";
import { toEntry } from "@/lib/server/rows";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const b = CreateEntry.parse(await request.json());
  const customer = await requireCustomer(ctx, b.customerId);
  validateEntryRole(customer.role, b);
  return toEntry(
    dbRow(
      await ctx.supabase
        .from("entries")
        .insert({
          shop_id: ctx.shop.id,
          customer_id: b.customerId,
          kind: b.kind,
          due_date: b.dueDate ?? null,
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
