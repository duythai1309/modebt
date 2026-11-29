import { MemberRole } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route, dbResult, HttpError } from "@/lib/server/http";
import { idSchema, type IdContext } from "@/lib/server/store";
import { member } from "../route";
export const PATCH = route(async (request: Request, context: IdContext) => {
  const ctx = await requireShop();
  if (ctx.role !== "owner") throw new HttpError(403);
  const id = idSchema.parse((await context.params).id);
  const role = MemberRole.exclude(["owner"]).parse((await request.json()).role);
  const row = dbResult(
    await ctx.supabase
      .from("shop_members")
      .update({ role })
      .eq("shop_id", ctx.shop.id)
      .eq("id", id)
      .neq("role", "owner")
      .select("*")
      .single(),
  );
  return member(row);
});
export const DELETE = route(async (_request: Request, context: IdContext) => {
  const ctx = await requireShop();
  if (ctx.role !== "owner") throw new HttpError(403);
  const id = idSchema.parse((await context.params).id);
  dbResult(
    await ctx.supabase
      .from("shop_members")
      .delete()
      .eq("shop_id", ctx.shop.id)
      .eq("id", id)
      .neq("role", "owner"),
  );
  return { ok: true };
});
