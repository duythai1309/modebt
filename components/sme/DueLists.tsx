"use client";
import type { CalendarEvent } from "@/lib/contracts";
import { useLedgerActions } from "@/lib/client/LedgerContext";

/** Nút hành động cho một khoản thu/trả trong lịch và danh sách khoản. */
export function DueActions({
  kind,
  partyId,
}: Pick<CalendarEvent, "kind" | "partyId">) {
  const { openEntry, canWrite } = useLedgerActions();
  if (!canWrite) return null;
  return (
    <div className="r6-due-actions">
      <button
        className={kind === "pay" ? "primary" : ""}
        onClick={() =>
          openEntry(kind === "pay" ? "payout" : "payment", partyId)
        }
      >
        {kind === "pay" ? "Đã trả" : "Nhận tiền"}
      </button>
    </div>
  );
}
