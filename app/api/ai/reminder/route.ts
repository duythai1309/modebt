import { ReminderRequest } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { customerLedger, getShareLink } from "@/lib/server/store";
import { reminderFacts, writeReminder } from "@/lib/server/ai/reminder";
import { createRateLimit } from "@/lib/server/rate-limit";
// Each call spends the OpenAI key; anonymous accounts are free to create.
const limit = createRateLimit(30, 3600000);
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  limit(ctx.userId);
  const { customerId, tone } = ReminderRequest.parse(await request.json());
  const now = new Date();
  const { customer, entries, promises } = await customerLedger(
    ctx,
    customerId,
    now,
  );
  const { url } = await getShareLink(ctx, customerId);
  const facts = reminderFacts(customer, entries, promises, ctx.shop, url, now);
  return {
    ...(await writeReminder(tone, facts)),
    balance: customer.balance,
    statementUrl: url,
  };
});
