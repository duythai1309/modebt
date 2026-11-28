import { createAdminClient } from "@/lib/server/supabase";
import { HttpError, route, dbResult } from "@/lib/server/http";
import { toShop, toCustomer, toEntry } from "@/lib/server/rows";
import { rowsFor } from "@/lib/server/store";
import { buildStatement } from "@/lib/server/statement";
type Context = { params: Promise<{ token: string }> };
const handler = route(async (_request: Request, { params }: Context) => {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{24,128}$/.test(token))
    throw new HttpError(404, "Link không còn hiệu lực");
  const admin = createAdminClient();
  const link = dbResult(
    await admin
      .from("share_links")
      .select("id,shop_id,customer_id")
      .eq("token", token)
      .is("revoked_at", null)
      .maybeSingle(),
  );
  if (!link) throw new HttpError(404, "Link không còn hiệu lực");
  const [shop, customer, entries] = await Promise.all([
    admin.from("shops").select("*").eq("id", link.shop_id).maybeSingle(),
    admin
      .from("customers")
      .select("*")
      .eq("id", link.customer_id)
      .eq("shop_id", link.shop_id)
      .is("archived_at", null)
      .maybeSingle(),
    rowsFor(admin, "entries", link.shop_id, link.customer_id),
  ]);
  const s = dbResult(shop),
    c = dbResult(customer);
  const stillActive = dbResult(
    await admin
      .from("share_links")
      .select("id")
      .eq("id", link.id)
      .is("revoked_at", null)
      .maybeSingle(),
  );
  if (!s || !c || !stillActive)
    throw new HttpError(404, "Link không còn hiệu lực");
  return buildStatement(
    toShop(s),
    toCustomer(c),
    entries.map(toEntry),
    new Date(),
  );
});
export async function GET(request: Request, context: Context) {
  const response = await handler(request, context);
  response.headers.set("X-Robots-Tag", "noindex");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
