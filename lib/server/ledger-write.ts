// Row encoders shared by the ordinary REST endpoints and atomic agent confirmations.
import type { z } from "zod";
import type {
  CreateCustomer,
  CreateEntry,
  CreatePromise,
  LogReminder,
  UpdateCash,
} from "@/lib/contracts";
import { normalizeVi, stripHonorific } from "@/lib/core/vi";
import type { ShopContext } from "./store";
export function partyRow(shopId: string, b: CreateCustomer) {
  return {
    ...b,
    shop_id: shopId,
    name_search:
      normalizeVi(stripHonorific(b.name)) + " " + normalizeVi(b.name),
  };
}
export function entryRow(ctx: ShopContext, b: CreateEntry) {
  return {
    shop_id: ctx.shop.id,
    customer_id: b.customerId,
    kind: b.kind,
    due_date: b.dueDate ?? null,
    amount: b.amount,
    items: b.items,
    note: b.note ?? null,
    occurred_at: b.occurredAt ?? new Date().toISOString(),
    source: b.source,
    created_by: ctx.userId,
  };
}
export function promiseRow(shopId: string, b: CreatePromise) {
  return {
    shop_id: shopId,
    customer_id: b.customerId,
    amount: b.amount,
    due_date: b.dueDate,
  };
}
export function reminderRow(
  shopId: string,
  b: z.infer<typeof LogReminder>,
  balance: number,
) {
  return {
    shop_id: shopId,
    customer_id: b.customerId,
    tone: b.tone,
    channel: b.channel,
    message: b.message,
    balance_at_send: balance,
  };
}
export function cashRow(shopId: string, b: z.infer<typeof UpdateCash>) {
  return { shop_id: shopId, ...b, updated_at: new Date().toISOString() };
}
