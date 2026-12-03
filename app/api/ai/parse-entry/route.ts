import { ParseEntryRequest } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { rowsFor } from "@/lib/server/store";
import { toCustomer } from "@/lib/server/rows";
import { parseEntry } from "@/lib/server/ai/parse-entry";
import { createRateLimit } from "@/lib/server/rate-limit";
// Each call spends the OpenAI key; anonymous accounts are free to create.
const limit = createRateLimit(60, 3600000);
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  limit(ctx.userId);
  const { text } = ParseEntryRequest.parse(await request.json());
  const customers = (await rowsFor(ctx.supabase, "customers", ctx.shop.id)).map(
    toCustomer,
  );
  return parseEntry(text, customers);
});
