import { reminderRow } from "@/lib/server/ledger-write";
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
      .insert(reminderRow(ctx.shop.id, b, customer.balance)),
  );
  return { ok: true };
});
