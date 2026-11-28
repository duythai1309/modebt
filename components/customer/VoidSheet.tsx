import { useState } from "react";
import type { Entry } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { Sheet } from "@/components/ui/Sheet";
import { MoneyInput } from "@/components/ui/MoneyInput";
export function VoidSheet({
  entry,
  onClose,
  onSaved,
}: {
  entry: Entry;
  onClose: () => void;
  onSaved: (replacement?: Entry) => void;
}) {
  const [replace, setReplace] = useState(false);
  const [amount, setAmount] = useState(entry.amount);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Sửa khoản ghi nhầm" onClose={onClose}>
      <p>Khoản cũ sẽ được giữ trong sổ với lý do hủy.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const reason = String(
            new FormData(e.currentTarget).get("reason"),
          ).trim();
          try {
            if (!reason) throw Error("Cần lý do hủy");
            const result = await api.voidEntry(entry.id, {
              reason,
              replacement: replace
                ? {
                    kind: entry.kind,
                    amount,
                    items: entry.items,
                    note: entry.note,
                    occurredAt: entry.occurredAt,
                    source: "manual",
                    dueDate: entry.kind === "purchase" ? entry.dueDate : null,
                  }
                : undefined,
            });
            onSaved(result.replacement ?? undefined);
            onClose();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Lý do hủy
          <input name="reason" required maxLength={120} />
        </label>
        <button
          type="button"
          aria-pressed={replace}
          onClick={() => setReplace(!replace)}
        >
          {replace ? "✓ " : ""}Ghi lại số tiền đúng
        </button>
        {replace && <MoneyInput value={amount} onChange={setAmount} />}{" "}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button disabled={busy || (replace && amount <= 0)} className="orange">
          Xác nhận hủy{replace ? " và ghi lại" : ""}
        </button>
      </form>
    </Sheet>
  );
}
