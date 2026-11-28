import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireShop } from "./auth";
import { dbResult, HttpError } from "./http";
import { toCustomer, toEntry, toPromise } from "./rows";
import { buildSummaries, effectivePromises } from "./summaries";
export type ShopContext = Awaited<ReturnType<typeof requireShop>>;
export const idSchema = z.string().uuid();
export type IdContext = { params: Promise<{ id: string }> };
type Row = Record<string, unknown>;
export async function rowsFor(
  supabase: SupabaseClient,
  table: string,
  shopId: string,
  customerId?: string,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = supabase
      .from(table)
      .select("*")
      .eq("shop_id", shopId)
      .order("id")
      .range(offset, offset + 999);
    if (customerId) query = query.eq("customer_id", customerId);
    if (table === "customers") query = query.is("archived_at", null);
    const page: Row[] = dbResult(await query) ?? [];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
export async function requireCustomer(ctx: ShopContext, id: string) {
  idSchema.parse(id);
  const row = dbResult(
    await ctx.supabase
      .from("customers")
      .select("*")
      .eq("shop_id", ctx.shop.id)
      .eq("id", id)
      .is("archived_at", null)
      .maybeSingle(),
  );
  if (!row) throw new HttpError(404, "Không tìm thấy khách");
  return toCustomer(row);
}
export async function customerLedger(
  ctx: ShopContext,
  id: string,
  now = new Date(),
) {
  const customer = await requireCustomer(ctx, id);
  const [entryRows, promiseRows] = await Promise.all([
    rowsFor(ctx.supabase, "entries", ctx.shop.id, id),
    rowsFor(ctx.supabase, "promises", ctx.shop.id, id),
  ]);
  const entries = entryRows
    .map(toEntry)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const promises = effectivePromises(promiseRows.map(toPromise), now);
  return {
    customer: buildSummaries([customer], entries, promises, now)[0],
    entries,
    promises,
  };
}
export function statementUrl(token: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (!base) throw new HttpError(503, "Chưa cấu hình địa chỉ ứng dụng");
  return new URL(`/s/${token}`, base).toString();
}
export async function getShareLink(ctx: ShopContext, customerId: string) {
  await requireCustomer(ctx, customerId);
  const find = async () =>
    dbResult(
      await ctx.supabase
        .from("share_links")
        .select("token")
        .eq("shop_id", ctx.shop.id)
        .eq("customer_id", customerId)
        .is("revoked_at", null)
        .maybeSingle(),
    );
  let row = await find();
  if (!row) {
    const token = randomBytes(18).toString("base64url");
    const result = await ctx.supabase
      .from("share_links")
      .insert({ shop_id: ctx.shop.id, customer_id: customerId, token })
      .select("token")
      .single();
    row = result.error?.code === "23505" ? await find() : dbResult(result);
  }
  if (!row) throw new HttpError(409, "Link vừa thay đổi, vui lòng thử lại");
  return { token: row.token as string, url: statementUrl(row.token as string) };
}
