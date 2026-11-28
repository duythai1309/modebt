import { requireShop } from "@/lib/server/auth";
import { route, dbResult } from "@/lib/server/http";
import { LogReminder } from "@/lib/contracts";
import { customerLedger, receivableOnly } from "@/lib/server/store";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const b = LogReminder.parse(await request.json());
  const { customer } = await customerLedger(ctx, b.customerId);
  receivableOnly(customer);
  dbResult(
    await ctx.supabase
      .from("reminders")
      .insert({
        shop_id: ctx.shop.id,
        customer_id: b.customerId,
        tone: b.tone,
        channel: b.channel,
        message: b.message,
        balance_at_send: customer.balance,
      }),
  );
  return { ok: true };
});
