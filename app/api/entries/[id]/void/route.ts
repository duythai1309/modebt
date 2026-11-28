import { requireShop } from "@/lib/server/auth";
import { route, dbResult } from "@/lib/server/http";
import { VoidEntry } from "@/lib/contracts";
import {
  idSchema,
  type IdContext,
  requireCustomer,
  validateEntryRole,
} from "@/lib/server/store";
import { toEntry } from "@/lib/server/rows";
import { HttpError } from "@/lib/server/http";
export const POST = route(async (request: Request, { params }: IdContext) => {
  const ctx = await requireShop();
  const id = idSchema.parse((await params).id);
  const body = VoidEntry.parse(await request.json());
  const row = dbResult(
    await ctx.supabase
      .from("entries")
      .select("id,customer_id")
      .eq("shop_id", ctx.shop.id)
      .eq("id", id)
      .maybeSingle(),
  );
  if (!row) throw new HttpError(404, "Không tìm thấy dòng ghi sổ");
  if (body.replacement) {
    const customer = await requireCustomer(ctx, row.customer_id);
    validateEntryRole(customer.role, body.replacement);
  }
  const result = dbResult(
    await ctx.supabase.rpc("void_entry", {
      entry_id: id,
      reason: body.reason,
      replacement: body.replacement ?? null,
    }),
  );
  return {
    voided: toEntry(result.voided),
    replacement: result.replacement ? toEntry(result.replacement) : null,
  };
});
