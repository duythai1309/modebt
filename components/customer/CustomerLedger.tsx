"use client";
import { PartyBook } from "@/components/sme/PartyBook";
export function CustomerLedger({ id }: { id: string }) {
  return <PartyBook role="customer" initialId={id} />;
}
