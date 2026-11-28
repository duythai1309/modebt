import { createAdminClient } from "@/lib/server/supabase";
import { HttpError, dbResult } from "@/lib/server/http";
import { toShop, toCustomer, toEntry } from "@/lib/server/rows";
import { rowsFor } from "@/lib/server/store";
import { buildStatement } from "@/lib/server/statement";
import type { Statement } from "@/lib/contracts";

/** Loads a public statement by share token. Throws HttpError(404) for unknown or revoked links. */
export async function loadStatement(token: string): Promise<Statement> {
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
  if (!s || !c || c.role === "supplier" || !stillActive)
    throw new HttpError(404, "Link không còn hiệu lực");
  return buildStatement(
    toShop(s),
    toCustomer(c),
    entries.map(toEntry),
    new Date(),
  );
}
