"use client";
import { useCallback, useSyncExternalStore } from "react";
import type { PayableDue } from "@/lib/contracts";
import { dueDays } from "./display";
export function payableAlert(date: string, enabled: boolean, now?: Date) {
  return enabled && dueDays(date, now) <= 2;
}
export function setPayableReminder(id: string, enabled: boolean) {
  try {
    localStorage.setItem(`modebt:payable-reminder:${id}`, enabled ? "1" : "0");
    window.dispatchEvent(new Event("payable-reminder-updated"));
  } catch {}
}
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("payable-reminder-updated", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("payable-reminder-updated", cb);
  };
}
export function usePayableAlerts(schedule: PayableDue[]) {
  const ids = schedule.map((d) => d.supplierId).join("|");
  const getter = useCallback(() => {
    try {
      return ids
        .split("|")
        .map(
          (id) => localStorage.getItem(`modebt:payable-reminder:${id}`) ?? "0",
        )
        .join("|");
    } catch {
      return "";
    }
  }, [ids]);
  const values = useSyncExternalStore(subscribe, getter, () => "").split("|");
  return schedule.filter((d, i) => payableAlert(d.dueDate, values[i] === "1"));
}
