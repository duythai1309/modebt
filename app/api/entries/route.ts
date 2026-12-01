import { entryRow } from "@/lib/server/ledger-write";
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
        .insert(entryRow(ctx, b))
        .select("*")
        .single(),
    ),
  );
});
