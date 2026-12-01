"use client";
import { useState } from "react";
import Link from "next/link";
import type { CalendarEvent, CustomerSummary, Promise_ } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { dueLabel } from "@/lib/client/display";
import { useLedgerActions } from "@/lib/client/LedgerContext";

export function DueActions({
  kind,
  partyId,
}: Pick<CalendarEvent, "kind" | "partyId">) {
  const { openEntry, canWrite } = useLedgerActions();
  return (
    <div className="r6-due-actions">
      {kind === "collect" && (
        <Link className="button" href={`/customers/${partyId}/remind`}>
          Nhắc
        </Link>
      )}
      {canWrite && (
        <button
          className={kind === "pay" ? "primary" : ""}
          onClick={() =>
            openEntry(kind === "pay" ? "payout" : "payment", partyId)
          }
        >
          {kind === "pay" ? "Đã trả" : "Nhận tiền"}
        </button>
      )}
    </div>
  );
}
export function DueLists({
  customers,
  suppliers,
  promises,
}: {
  customers: CustomerSummary[];
  suppliers: CustomerSummary[];
  promises: Promise_[];
}) {
  const [tab, setTab] = useState<"collect" | "pay">("collect");
  const sections = [
    {
      kind: "collect" as const,
      title: "Cần thu",
      path: "/customers",
      parties: customers,
    },
    {
      kind: "pay" as const,
      title: "Cần trả",
      path: "/suppliers",
      parties: suppliers,
    },
  ];
  return (
    <div className="r6-due-lists">
      <div
        className="r6-due-tabs"
        role="tablist"
        aria-label="Các khoản cần xử lý"
      >
        {sections.map((s) => (
          <button
            key={s.kind}
            role="tab"
            aria-selected={tab === s.kind}
            aria-controls={"due-" + s.kind}
            id={"tab-" + s.kind}
            onClick={() => setTab(s.kind)}
          >
            {s.title}
          </button>
        ))}
      </div>
      {sections.map((s) => {
        const rows = s.parties
          .filter((p) => p.balance > 0)
          .map((p) => ({
            party: p,
            date:
              s.kind === "pay"
                ? p.nextDue?.dueDate
                : promises
                    .filter((e) => e.customerId === p.id && e.status !== "kept")
                    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
                    ?.dueDate,
          }))
          .sort(
            (a, b) =>
              (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
              b.party.balance - a.party.balance,
          );
        return (
          <section
            key={s.kind}
            id={"due-" + s.kind}
            className={
              "card r6-due-panel " + (tab === s.kind ? "selected" : "")
            }
            aria-label={s.title}
          >
            <header className="row">
              <h2>{s.title}</h2>
              <Link className="r3-text-link" href={s.path}>
                Xem tất cả
              </Link>
            </header>
            {!rows.length && (
              <p className="muted">
                Chưa có khoản {s.kind === "collect" ? "cần thu" : "cần trả"}.
              </p>
            )}
            {rows.slice(0, 5).map(({ party, date }) => (
              <div className="r6-due-row" key={party.id}>
                <div>
                  <Link
                    href={s.path + "/" + party.id}
                    className="r6-party-name"
                  >
                    {party.name}
                  </Link>
                  <p
                    className={
                      date &&
                      date <
                        new Intl.DateTimeFormat("sv-SE", {
                          timeZone: "Asia/Ho_Chi_Minh",
                        }).format(new Date())
                        ? "debt"
                        : "muted"
                    }
                  >
                    {date ? dueLabel(date) : "Chưa hẹn ngày"}
                  </p>
                </div>
                <strong>{formatVnd(party.balance)}</strong>
                <DueActions kind={s.kind} partyId={party.id} />
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
