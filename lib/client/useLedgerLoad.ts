"use client";
import { useEffect } from "react";
import { useLoad } from "./useLoad";
export function useLedgerLoad<T>(load: () => Promise<T>) {
  const state = useLoad(load);
  const refresh = state.refresh;
  useEffect(() => {
    const update = () => void refresh();
    window.addEventListener("ledger-updated", update);
    return () => window.removeEventListener("ledger-updated", update);
  }, [refresh]);
  return state;
}
export function ledgerChanged() {
  window.dispatchEvent(new Event("ledger-updated"));
}
