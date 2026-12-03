"use client";
import type { Entry, EntryKind } from "@/lib/contracts";
import { EntryForm } from "./EntryForm";
export type EntrySheetProps = {
  id?: string;
  balance?: number;
  onClose: () => void;
  onSaved: (entry: Entry, name?: string) => void;
};
export function CustomerCreditSheet(props: EntrySheetProps) {
  return <EntryForm {...props} kind="credit" />;
}
export function CustomerPaymentSheet(props: EntrySheetProps) {
  return <EntryForm {...props} kind="payment" />;
}
export function SupplierPurchaseSheet(props: EntrySheetProps) {
  return <EntryForm {...props} kind="purchase" />;
}
export function SupplierPayoutSheet(props: EntrySheetProps) {
  return <EntryForm {...props} kind="payout" />;
}
/** Existing callers retain openEntry(kind, id); each kind mounts its own screen. */
export function EntrySheet({
  kind,
  ...props
}: EntrySheetProps & { kind: EntryKind }) {
  switch (kind) {
    case "credit":
      return <CustomerCreditSheet {...props} />;
    case "payment":
      return <CustomerPaymentSheet {...props} />;
    case "purchase":
      return <SupplierPurchaseSheet {...props} />;
    case "payout":
      return <SupplierPayoutSheet {...props} />;
  }
}
