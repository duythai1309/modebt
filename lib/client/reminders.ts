"use client";
import { useSyncExternalStore } from "react";
import type { Channel } from "@/lib/contracts";
export type LastReminder = { createdAt: string; channel: Channel };
const key = (id: string) => `so-no:last-reminder:${id}`;
export function parseLastReminder(raw: string | null): LastReminder | null {
  try {
    const r = JSON.parse(raw ?? "null");
    return r &&
      typeof r.createdAt === "string" &&
      Number.isFinite(Date.parse(r.createdAt)) &&
      ["zalo", "sms", "copy"].includes(r.channel)
      ? r
      : null;
  } catch {
    return null;
  }
}
export function readLastReminder(id: string) {
  try {
    return parseLastReminder(localStorage.getItem(key(id)));
  } catch {
    return null;
  }
}
export function rememberReminder(id: string, channel: Channel) {
  try {
    localStorage.setItem(
      key(id),
      JSON.stringify({ createdAt: new Date().toISOString(), channel }),
    );
    window.dispatchEvent(new Event("reminder-updated"));
  } catch {
    /* Sharing remains available when browser storage is disabled. */
  }
}
export function within24Hours(last: LastReminder | null, now = Date.now()) {
  const age = last ? now - Date.parse(last.createdAt) : Infinity;
  return age >= 0 && age < 86400000;
}
export function lastReminderLabel(last: LastReminder, now = Date.now()) {
  const days = Math.max(
    0,
    Math.floor((now - Date.parse(last.createdAt)) / 86400000),
  );
  const channel = { zalo: "Zalo", sms: "SMS", copy: "sao chép" }[last.channel];
  return `Đã nhắc ${days === 0 ? "hôm nay" : `${days} ngày trước`} qua ${channel}`;
}
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("reminder-updated", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("reminder-updated", cb);
  };
}
export function useLastReminder(id: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key(id));
      } catch {
        return null;
      }
    },
    () => null,
  );
  return parseLastReminder(raw);
}
