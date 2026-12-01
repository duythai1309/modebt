import { z } from "zod";
import {
  Item,
  PartyRole,
  EntryKind,
  type Shop,
  type Customer,
  type Entry,
  type Promise_,
} from "@/lib/contracts";
type Row = Record<string, unknown>;
const text = z.string();
const items = z.array(Item);
const source = z.enum(["manual", "voice", "scan", "bank"]);
const str = (value: unknown) => text.parse(value);
const nullable = (value: unknown) => (value == null ? null : str(value));
const money = z.coerce
  .number()
  .int()
  .min(-Number.MAX_SAFE_INTEGER)
  .max(Number.MAX_SAFE_INTEGER);
export const toMoney = (value: unknown) => money.parse(value);
export function toShop(r: Row): Shop {
  return {
    id: str(r.id),
    name: str(r.name),
    bankBin: nullable(r.bank_bin),
    bankAccount: nullable(r.bank_account),
    bankAccountName: nullable(r.bank_account_name),
  };
}
export function toCustomer(r: Row): Customer {
  return {
    id: str(r.id),
    role: PartyRole.parse(r.role ?? "customer"),
    name: str(r.name),
    phone: nullable(r.phone),
    note: nullable(r.note),
    createdAt: str(r.created_at),
  };
}
export function toEntry(r: Row): Entry {
  return {
    id: str(r.id),
    customerId: str(r.customer_id),
    kind: EntryKind.parse(r.kind),
    dueDate: nullable(r.due_date),
    amount: toMoney(r.amount),
    items: items.parse(r.items ?? []),
    note: nullable(r.note),
    occurredAt: str(r.occurred_at),
    source: source.parse(r.source),
    voidedAt: nullable(r.voided_at),
    voidReason: nullable(r.void_reason),
    replacesEntryId: nullable(r.replaces_entry_id),
    ...(r.created_by_label !== undefined
      ? { createdByLabel: nullable(r.created_by_label) }
      : {}),
  };
}
export function toPromise(r: Row): Promise_ {
  return {
    id: str(r.id),
    customerId: str(r.customer_id),
    amount: toMoney(r.amount),
    dueDate: str(r.due_date),
    status: z.enum(["open", "kept", "missed"]).parse(r.status),
  };
}
