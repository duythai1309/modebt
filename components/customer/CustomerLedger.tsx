"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowDownLeft,
  BellRing,
  CalendarClock,
} from "lucide-react";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import type { Entry, EntryKind } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { formatVnd, formatDay } from "@/lib/core/format";
import { LastReminderNote } from "./LastReminderNote";
import { Header } from "./Header";
import { Timeline } from "./Timeline";
import { EntrySheet } from "./EntrySheet";
import { VoidSheet } from "./VoidSheet";
import { PromiseSheet } from "./PromiseSheet";
import { ShareLinkButton } from "./ShareLinkButton";
export function CustomerLedger({ id }: { id: string }) {
  const { data, error, refresh, setData } = useLoad(
    useCallback(() => api.getCustomer(id), [id]),
  );
  const { notify } = useLedgerActions();
  useEffect(() => {
    const update = () => void refresh();
    window.addEventListener("ledger-updated", update);
    return () => window.removeEventListener("ledger-updated", update);
  }, [refresh]);
  const [kind, setKind] = useState<EntryKind>();
  const [voided, setVoided] = useState<Entry>();
  const [promise, setPromise] = useState(false);
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (!data) return <div className="skeleton">Đang mở sổ khách…</div>;
  return (
    <>
      <Link className="back" href="/">
        ← Danh sách khách
      </Link>
      <Header customer={data.customer} />
      <div className="actions customer-actions">
        <button className="primary" onClick={() => setKind("credit")}>
          <ArrowUpRight size={20} aria-hidden="true" />
          Ghi nợ
        </button>
        <button className="paid-button" onClick={() => setKind("payment")}>
          <ArrowDownLeft size={20} aria-hidden="true" />
          Nhận tiền
        </button>
        <Link className="button" href={`/customers/${id}/remind`}>
          <BellRing size={20} aria-hidden="true" />
          Nhắc
        </Link>
        <button onClick={() => setPromise(true)}>
          <CalendarClock size={20} aria-hidden="true" />
          Hẹn trả
        </button>
      </div>
      <LastReminderNote id={id} />
      {data.promises.map((p) => (
        <p className="notice" key={p.id}>
          Hẹn {formatDay(p.dueDate)}: {formatVnd(p.amount)} ·{" "}
          {p.status === "open"
            ? "Đang chờ"
            : p.status === "kept"
              ? "Đã giữ hẹn"
              : "Đã lỡ hẹn"}
        </p>
      ))}
      <Timeline entries={data.entries} onSelect={setVoided} />
      <ShareLinkButton id={id} />
      {kind && (
        <EntrySheet
          id={id}
          kind={kind}
          balance={data.customer.balance}
          onClose={() => setKind(undefined)}
          onSaved={(entry) => {
            notify(entry, data.customer.name);
            setData({
              ...data,
              entries: [entry, ...data.entries],
              customer: {
                ...data.customer,
                balance:
                  data.customer.balance +
                  (entry.kind === "credit" ? entry.amount : -entry.amount),
              },
            });
            void refresh();
          }}
        />
      )}
      {voided && (
        <VoidSheet
          entry={voided}
          onClose={() => setVoided(undefined)}
          onSaved={(replacement) => {
            if (replacement) notify(replacement, data.customer.name);
            void refresh();
          }}
        />
      )}{" "}
      {promise && (
        <PromiseSheet
          id={id}
          balance={data.customer.balance}
          onClose={() => setPromise(false)}
          onSaved={() => void refresh()}
        />
      )}
    </>
  );
}
