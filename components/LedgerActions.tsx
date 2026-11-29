"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Undo2, X } from "lucide-react";
import type { Entry, EntryKind } from "@/lib/contracts";
import { LedgerContext } from "@/lib/client/LedgerContext";
import { round3 } from "@/lib/client/round3";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { formatVnd } from "@/lib/core/format";
import { EntrySheet } from "./customer/EntrySheet";
import { Sheet } from "./ui/Sheet";

function ReminderPicker({ onClose }: { onClose: () => void }) {
  const { data, error } = useLoad(useCallback(() => api.listCustomers(), []));
  const router = useRouter();
  return (
    <Sheet title="Nhắc khách nào?" onClose={onClose}>
      <p className="muted">Chọn một khách để soạn lời nhắc khéo.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="skeleton">Đang mở danh sách…</p>}
      {data?.length === 0 && <p>Thêm khách đầu tiên để bắt đầu nhé.</p>}
      <div className="stack">
        {data?.map((c) => (
          <button
            className="row"
            key={c.id}
            onClick={() => {
              onClose();
              router.push(`/customers/${c.id}/remind`);
            }}
          >
            <span>{c.name}</span>
            <strong className="debt">{formatVnd(c.balance)}</strong>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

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
  const [entry, setEntry] = useState<{ kind: EntryKind; id?: string }>();
  const [remind, setRemind] = useState(false);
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
          if (canWrite) setEntry({ kind, id });
        },
        openQuick: () => {
          if (canWrite) setEntry({ kind: "credit" });
        },
        openReminder: () => setRemind(true),
        notify,
      }}
    >
      {children}
      {entry && (
        <EntrySheet
          kind={entry.kind}
          id={entry.id}
          onClose={() => setEntry(undefined)}
          onSaved={(entry, name) => notify(entry, name)}
        />
      )}
      {remind && <ReminderPicker onClose={() => setRemind(false)} />}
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
