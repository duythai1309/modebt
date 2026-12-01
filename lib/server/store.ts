import { appBaseUrl } from "@/lib/server/app-url";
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
  columns = "*",
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 1000) {
    let query = supabase
      .from(table)
      .select<string, Row>(columns)
      .eq("shop_id", shopId)
      .order("id")
      .range(offset, offset + 999);
    if (customerId) query = query.eq("customer_id", customerId);
    if (table === "customers") query = query.is("archived_at", null);
    const page = dbResult(await query) ?? [];
    rows.push(...page);
    if (page.length < 1000) {
      if (table === "entries" && columns === "*") {
        const members = await rowsFor(supabase, "shop_members", shopId);
        if (members.length > 1)
          for (const entry of rows)
            entry.created_by_label =
              members.find((m) => m.user_id === entry.created_by)?.label ??
              null;
      }
      return rows;
    }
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
  return new URL(`/s/${token}`, appBaseUrl()).toString();
}
export async function getShareLink(ctx: ShopContext, customerId: string) {
  receivableOnly(await requireCustomer(ctx, customerId));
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

export function validateEntryRole(
  role: "customer" | "supplier",
  entry: { kind: string; dueDate?: string | null },
) {
  const allowed =
    role === "supplier" ? ["purchase", "payout"] : ["credit", "payment"];
  if (!allowed.includes(entry.kind))
    throw new HttpError(400, "Loại giao dịch không phù hợp đối tác");
  if (entry.dueDate != null) {
    const date = new Date(entry.dueDate + "T00:00:00Z");
    if (
      entry.kind !== "purchase" ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== entry.dueDate
    )
      throw new HttpError(400, "Hạn trả không hợp lệ");
  }
}
export function receivableOnly(customer: { role: string }) {
  if (customer.role === "supplier")
    throw new HttpError(400, "Chức năng chỉ dành cho khách hàng");
}
