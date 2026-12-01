import { calendarToday } from "@/lib/core/calendar";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { CreatePromise } from "@/lib/contracts";
import { Sheet } from "@/components/ui/Sheet";
import { MoneyInput } from "@/components/ui/MoneyInput";
export function PromiseSheet({
  id,
  balance,
  onClose,
  onSaved,
}: {
  id: string;
  balance: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(Math.max(0, balance));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Hẹn thanh toán" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const dueDate = String(new FormData(e.currentTarget).get("due"));
          const parsed = CreatePromise.safeParse({
            customerId: id,
            amount,
            dueDate,
          });
          if (!parsed.success) {
            setError("Bạn kiểm tra số tiền và ngày hẹn nhé.");
            return;
          }
          setBusy(true);
          try {
            await api.createPromise(parsed.data);
            onSaved();
            onClose();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <MoneyInput value={amount} onChange={setAmount} />
        <label>
          Ngày hẹn
          <input
            name="due"
            type="date"
            required
            min={calendarToday()}
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || amount <= 0}>
          Lưu hẹn thanh toán
        </button>
      </form>
    </Sheet>
  );
}
