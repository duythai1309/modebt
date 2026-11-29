import type {
  Customer,
  EntryKind,
  Item,
  ParseEntryResponse,
  PartyRole,
} from "../shared/contracts";
import { addDays } from "./format";
export type Draft = {
  kind: EntryKind;
  customerId: string;
  customerName: string;
  amountText: string;
  note: string;
  dueDate: string;
  source: "manual" | "voice";
  transcript: string;
  items: Item[];
  confidence: number;
  warnings: string[];
};
export const roleForKind = (kind: EntryKind): PartyRole =>
  kind === "purchase" || kind === "payout" ? "supplier" : "customer";
export const emptyDraft = (): Draft => ({
  kind: "credit",
  customerId: "",
  customerName: "",
  amountText: "",
  note: "",
  dueDate: addDays(15),
  source: "manual",
  transcript: "",
  items: [],
  confidence: 1,
  warnings: [],
});
export function draftFromParsed(
  text: string,
  result: ParseEntryResponse,
  parties: Pick<Customer, "id" | "name" | "role">[],
): Draft {
  const p = result.parsed;
  const pool = parties.filter((c) => c.role === roleForKind(p.kind));
  // Candidate ranking is authoritative; a misheard name must not override its ID.
  const found =
    result.candidates
      .map((candidate) => pool.find((c) => c.id === candidate.id))
      .find((c) => c !== undefined) ??
    pool.find(
      (c) =>
        c.name.toLocaleLowerCase("vi") ===
        p.customerName?.toLocaleLowerCase("vi"),
    );
  return {
    ...emptyDraft(),
    kind: p.kind,
    customerId: found?.id ?? "",
    customerName: found?.name ?? p.customerName ?? "",
    amountText: p.amount ? String(p.amount) : "",
    dueDate: p.kind === "purchase" ? (p.dueDate ?? addDays(15)) : "",
    source: "voice",
    transcript: text,
    items: p.items,
    confidence: p.confidence,
    warnings: result.warnings,
  };
}
export function changeDraftKind(draft: Draft, kind: EntryKind): Draft {
  const sameRole = roleForKind(draft.kind) === roleForKind(kind);
  return {
    ...draft,
    kind,
    ...(!sameRole ? { customerId: "", customerName: "" } : {}),
    dueDate: kind === "purchase" ? draft.dueDate || addDays(15) : "",
  };
}
