import { requireShop } from "@/lib/server/auth";
import { route, dbRow } from "@/lib/server/http";
import { UpdateShop } from "@/lib/contracts";
import { toShop } from "@/lib/server/rows";
export const GET = route(async () => (await requireShop()).shop);
export const PATCH = route(async (request: Request) => {
  const ctx = await requireShop();
  const body = UpdateShop.parse(await request.json());
  const fields = {
    name: body.name,
    bank_bin: body.bankBin,
    bank_account: body.bankAccount,
    bank_account_name: body.bankAccountName,
  };
  const patch = Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v !== undefined),
  );
  if (!Object.keys(patch).length) return ctx.shop;
  return toShop(
    dbRow(
      await ctx.supabase
        .from("shops")
        .update(patch)
        .eq("id", ctx.shop.id)
        .select("*")
        .single(),
    ),
  );
});
