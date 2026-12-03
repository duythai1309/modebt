"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ledgerRefresh } from "./ledger-refresh";

export function useLedgerLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const current = useRef<ReturnType<typeof ledgerRefresh> | null>(null);
  const refresh = useCallback(async () => {
    await current.current?.refresh();
  }, []);

  useEffect(() => {
    const controller = ledgerRefresh(async () => {
      try {
        const value = await load();
        if (current.current === controller) {
          setData(value);
          setError("");
        }
      } catch (e) {
        if (current.current === controller)
          setError(e instanceof Error ? e.message : "Không tải được dữ liệu");
      }
    });
    current.current = controller;
    void controller.refresh();
    window.addEventListener("ledger-updated", controller.refresh);
    window.addEventListener("focus", controller.foreground);
    document.addEventListener("visibilitychange", controller.foreground);
    return () => {
      controller.dispose();
      current.current = null;
      window.removeEventListener("ledger-updated", controller.refresh);
      window.removeEventListener("focus", controller.foreground);
      document.removeEventListener("visibilitychange", controller.foreground);
    };
  }, [load]);
  return { data, error, refresh, setData };
}
export function ledgerChanged() {
  window.dispatchEvent(new Event("ledger-updated"));
}
