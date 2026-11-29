import type { IncomingPayment } from "@/lib/contracts";
import { matchIncoming } from "@/lib/core/finance";
import type { CustomerSummary } from "@/lib/contracts";
export function incoming(
  row: Record<string, unknown>,
  customers: CustomerSummary[],
): IncomingPayment {
  return {
    id: String(row.id),
    amount: Number(row.amount),
    memo: String(row.memo),
    receivedAt: String(row.received_at),
    status: row.status as IncomingPayment["status"],
    entryId: row.entry_id as string | null,
    ...matchIncoming(Number(row.amount), String(row.memo), customers),
  };
}
