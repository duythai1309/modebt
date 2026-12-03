"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Undo2, X } from "lucide-react";
import type { Entry, EntryKind } from "@/lib/contracts";
import { LedgerContext } from "@/lib/client/LedgerContext";
import { round3 } from "@/lib/client/round3";
import { api } from "@/lib/client/api";
import { formatVnd } from "@/lib/core/format";
import { EntrySheet } from "./customer/EntrySheet";
import { EntryChooser } from "./customer/EntryChooser";

export function LedgerActionsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [canWrite, setCanWrite] = useState(false);
  useEffect(() => {
    round3
      .members()
      .then((m) => setCanWrite(m.me.role !== "viewer"))
      .catch(() => setCanWrite(false));
  }, []);
  const [choosing, setChoosing] = useState(false);
  const [entry, setEntry] = useState<{ kind: EntryKind; id?: string }>();
  const [toast, setToast] = useState<{ entry: Entry; name?: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!toast || busy) return;
    const timer = setTimeout(() => setToast(undefined), 6000);
    return () => clearTimeout(timer);
  }, [toast, busy]);
  const notify = (entry: Entry, name?: string) => {
    setToast({ entry, name });
    setError("");
    window.dispatchEvent(new Event("ledger-updated"));
  };
  return (
    <LedgerContext.Provider
      value={{
        canWrite,
        openEntry: (kind, id) => {
          if (canWrite) {
            setChoosing(false);
            setEntry({ kind, id });
          }
        },
        openQuick: () => {
          if (canWrite) {
            setEntry(undefined);
            setChoosing(true);
          }
        },
        notify,
      }}
    >
      {children}
      {choosing && canWrite && (
        <EntryChooser
          onClose={() => setChoosing(false)}
          onChoose={(kind) => {
            setChoosing(false);
            setEntry({ kind });
          }}
        />
      )}
      {entry && canWrite && (
        <EntrySheet
          key={`${entry.kind}:${entry.id ?? "new"}`}
          kind={entry.kind}
          id={entry.id}
          onClose={() => setEntry(undefined)}
          onSaved={(entry, name) => notify(entry, name)}
        />
      )}
      {toast && (
        <aside className="toast" aria-label="Thông báo ghi sổ">
          <div className="row">
            <p role="status">
              <CheckCircle2 size={20} aria-hidden="true" /> Đã ghi{" "}
              {formatVnd(toast.entry.amount)}
              {toast.name ? ` cho ${toast.name}` : ""}
            </p>
            <button
              className="icon-button"
              aria-label="Đóng thông báo"
              onClick={() => setToast(undefined)}
            >
              <X size={20} />
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api.voidEntry(toast.entry.id, { reason: "Hoàn tác" });
                setToast(undefined);
                window.dispatchEvent(new Event("ledger-updated"));
              } catch {
                setError("Chưa hoàn tác được. Bạn thử lại nhé.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Undo2 size={18} aria-hidden="true" /> Hoàn tác
          </button>
        </aside>
      )}
    </LedgerContext.Provider>
  );
}
