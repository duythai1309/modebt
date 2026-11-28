import { requireShop } from "@/lib/server/auth";
import { route, dbRow } from "@/lib/server/http";
import { UpdateCustomer } from "@/lib/contracts";
import { normalizeVi, stripHonorific } from "@/lib/core/vi";
import { toCustomer } from "@/lib/server/rows";
import { customerLedger, requireCustomer, type IdContext } from "@/lib/server/store";
export const GET = route(async (_request: Request, {params}: IdContext) => {
 const ctx = await requireShop();
 return customerLedger(ctx,(await params).id);
});
export const PATCH = route(async (request: Request, {params}: IdContext) => {
 const ctx = await requireShop();
 const id = (await params).id;
 const customer = await requireCustomer(ctx,id);
 const body = UpdateCustomer.parse(await request.json());
 if (!Object.keys(body).length) return customer;
 const patch = body.name ? {...body,name_search:normalizeVi(stripHonorific(body.name))+" "+normalizeVi(body.name)} : body;
 return toCustomer(dbRow(await ctx.supabase.from("customers").update(patch).eq("shop_id",ctx.shop.id).eq("id",id).select("*").single()));
});
