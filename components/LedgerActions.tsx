"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Undo2, X } from "lucide-react";
import type { Entry, EntryKind } from "@/lib/contracts";
import { LedgerContext } from "@/lib/client/LedgerContext";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { formatVnd } from "@/lib/core/format";
import { EntrySheet } from "./customer/EntrySheet";
import { QuickEntry } from "./home/QuickEntry";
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
  const [kind, setKind] = useState<EntryKind>();
  const [quick, setQuick] = useState(false);
  const [remind, setRemind] = useState(false);
  const [toast, setToast] = useState<{ entry: Entry; name?: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const notify = (entry: Entry, name?: string) => {
    setToast({ entry, name });
    setError("");
    window.dispatchEvent(new Event("ledger-updated"));
  };
  return (
    <LedgerContext.Provider
      value={{
        openEntry: setKind,
        openQuick: () => setQuick(true),
        openReminder: () => setRemind(true),
        notify,
      }}
    >
      {children}
      {kind && (
        <EntrySheet
          kind={kind}
          onClose={() => setKind(undefined)}
          onSaved={(entry) => notify(entry)}
        />
      )}
      {quick && (
        <Sheet title="Ghi nhanh" onClose={() => setQuick(false)}>
          <QuickEntry onDone={() => setQuick(false)} />
        </Sheet>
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
