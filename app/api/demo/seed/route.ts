import { createHash, randomBytes } from "node:crypto";
import type { DemoSeedResponse } from "@/lib/contracts";
import { normalizeVi, stripHonorific } from "@/lib/core/vi";
import { requireShop } from "@/lib/server/auth";
import {
  demoCustomers,
  demoSupportingData,
  DEMO_SHOP,
} from "@/lib/server/demo-data";
import { dbResult, HttpError, route } from "@/lib/server/http";

// Stable UUIDv8 IDs make concurrent attempts collide at the first batch insert,
// including attempts handled by different server instances.
function customerId(shopId: string, index: number): string {
  const bytes = createHash("sha256")
    .update(`so-no-demo:${shopId}:${index}`)
    .digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export const POST = route(async (): Promise<DemoSeedResponse> => {
  const { supabase, shop, userId } = await requireShop();
  const existing = await supabase
    .from("customers")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shop.id);
  dbResult(existing);
  if (existing.count === null)
    throw new HttpError(500, "Không kiểm tra được sổ");
  if (existing.count > 0) throw new HttpError(409, "Sổ đã có khách");
  const now = new Date();
  const fixtures = demoCustomers(now);
  const support = demoSupportingData(now);
  const customers = fixtures.map((c, index) => ({
    id: customerId(shop.id, index),
    shop_id: shop.id,
    role: c.role,
    name: c.name,
    phone: c.phone,
    note: c.note,
    name_search:
      normalizeVi(stripHonorific(c.name)) + " " + normalizeVi(c.name),
  }));
  const inserted = await supabase.from("customers").insert(customers);
  if (inserted.error?.code === "23505")
    throw new HttpError(409, "Sổ đã có khách");
  dbResult(inserted);
  const entries = fixtures.flatMap((c, index) =>
    c.entries.map((e, entryIndex) => ({
      id: customerId(shop.id + ":entry:" + index, entryIndex),
      shop_id: shop.id,
      customer_id: customers[index].id,
      kind: e.kind,
      due_date: e.dueDate,
      amount: e.amount,
      items: e.items,
      note: e.note,
      occurred_at: e.occurredAt,
      source: e.source,
      created_by: userId,
    })),
  );
  dbResult(await supabase.from("entries").insert(entries));
  const promises = fixtures.flatMap((c, index) =>
    c.promises.map((p) => ({
      shop_id: shop.id,
      customer_id: customers[index].id,
      amount: p.amount,
      due_date: p.dueDate,
      status: p.status,
    })),
  );
  if (promises.length)
    dbResult(await supabase.from("promises").insert(promises));
  const patch: Record<string, string> = {};
  if (!shop.name.trim() || shop.name === "Tiệm của tôi")
    patch.name = DEMO_SHOP.name;
  if (!shop.bankBin && !shop.bankAccount && !shop.bankAccountName) {
    patch.bank_bin = DEMO_SHOP.bankBin!;
    patch.bank_account = DEMO_SHOP.bankAccount!;
    patch.bank_account_name = DEMO_SHOP.bankAccountName!;
  }
  if (Object.keys(patch).length)
    dbResult(await supabase.from("shops").update(patch).eq("id", shop.id));
  dbResult(
    await supabase
      .from("cash_snapshots")
      .upsert({ shop_id: shop.id, ...support.cash }, { onConflict: "shop_id" }),
  );
  dbResult(
    await supabase.from("monthly_figures").upsert(
      support.monthlyFigures.map((row) => ({ shop_id: shop.id, ...row })),
      { onConflict: "shop_id,month" },
    ),
  );
  dbResult(
    await supabase.from("reminders").insert(
      support.reminders.map(({ customerIndex, ...row }) => ({
        shop_id: shop.id,
        customer_id: customers[customerIndex].id,
        ...row,
      })),
    ),
  );
  dbResult(
    await supabase.from("incoming_payments").insert(
      support.incoming.map(({ customerIndex, ...row }) => {
        const customer =
          customerIndex === null ? null : customers[customerIndex];
        const matched = customer
          ? entries.find(
              (e) =>
                e.customer_id === customer.id &&
                e.kind === "payment" &&
                e.source === "bank",
            )
          : null;
        if (customer && !matched)
          throw new HttpError(500, "Thiếu khoản thanh toán mẫu");
        return {
          shop_id: shop.id,
          ...row,
          matched_customer_id: customer?.id ?? null,
          entry_id: matched?.id ?? null,
        };
      }),
    ),
  );
  dbResult(
    await supabase.from("share_links").insert({
      shop_id: shop.id,
      customer_id: customers[0].id,
      token: randomBytes(24).toString("base64url"),
    }),
  );
  return { created: customers.length };
});
