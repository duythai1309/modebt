"use client";
import { createContext, useContext } from "react";
import type { Entry, EntryKind } from "@/lib/contracts";
export type LedgerActions = {
  canWrite: boolean;
  openEntry: (kind: EntryKind, id?: string) => void;
  openQuick: () => void;
  openReminder: () => void;
  notify: (entry: Entry, name?: string) => void;
};
export const LedgerContext = createContext<LedgerActions | null>(null);
export function useLedgerActions() {
  const value = useContext(LedgerContext);
  if (!value) throw new Error("Thiếu ngữ cảnh sổ");
  return value;
}
