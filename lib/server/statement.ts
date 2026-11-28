import type { Shop, Customer, Entry, Statement } from "@/lib/contracts";
import { HttpError } from "./http";
import { balance } from "@/lib/core/ledger";
import { vietqrPayload } from "@/lib/core/vietqr";
import { stripHonorific } from "@/lib/core/vi";
export function buildStatement(
  shop: Shop,
  customer: Customer,
  entries: Entry[],
  now: Date,
): Statement {
  if (customer.role === "supplier")
    throw new HttpError(404, "Không tìm thấy sổ");
  const visible = entries
    .filter((e) => e.customerId === customer.id && !e.voidedAt)
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const amount = balance(visible);
  return {
    shopName: shop.name,
    customerName: customer.name,
    balance: amount,
    entries: visible.map(({ kind, amount, items, note, occurredAt }) => ({
      kind,
      amount,
      items,
      note,
      occurredAt,
    })),
    vietqr:
      shop.bankBin && shop.bankAccount && amount > 0
        ? {
            payload: vietqrPayload({
              bin: shop.bankBin,
              account: shop.bankAccount,
              amount,
              memo: "TRA NO " + stripHonorific(customer.name),
            }),
            bankBin: shop.bankBin,
            bankAccount: shop.bankAccount,
            bankAccountName: shop.bankAccountName,
          }
        : null,
    generatedAt: now.toISOString(),
  };
}
