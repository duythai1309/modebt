import { requireShop } from "@/lib/server/auth";
import { route, dbRow } from "@/lib/server/http";
import { CreatePromise } from "@/lib/contracts";
import { requireCustomer, receivableOnly } from "@/lib/server/store";
import { toPromise } from "@/lib/server/rows";
import { HttpError } from "@/lib/server/http";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const b = CreatePromise.parse(await request.json());
  const date = new Date(b.dueDate + "T00:00:00Z");
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== b.dueDate
  )
    throw new HttpError(400, "Ngày hẹn không hợp lệ");
  receivableOnly(await requireCustomer(ctx, b.customerId));
  return toPromise(
    dbRow(
      await ctx.supabase
        .from("promises")
        .insert({
          shop_id: ctx.shop.id,
          customer_id: b.customerId,
          amount: b.amount,
          due_date: b.dueDate,
        })
        .select("*")
        .single(),
    ),
  );
});
