"use client";
import { useEffect } from "react";
import { subscribeLedgerRefresh } from "./ledger-refresh";
import { useLoad } from "./useLoad";
export function useLedgerLoad<T>(load: () => Promise<T>) {
  const state = useLoad(load);
  const refresh = state.refresh;
  useEffect(() => subscribeLedgerRefresh(refresh), [refresh]);
  return state;
}
export function ledgerChanged() {
  window.dispatchEvent(new Event("ledger-updated"));
}
