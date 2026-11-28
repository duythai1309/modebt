import { useCallback, useState } from "react";
import { Plus, ShoppingBag } from "lucide-react";
import {
  CreateEntry,
  type EntryKind,
  type Entry,
  type Item,
  type CustomerSummary,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { formatVnd } from "@/lib/core/format";
import { Sheet } from "@/components/ui/Sheet";
import { MoneyInput } from "@/components/ui/MoneyInput";

export function EntrySheet({
  id,
  kind,
  balance,
  onClose,
  onSaved,
}: {
  id?: string;
  kind: EntryKind;
  balance?: number;
  onClose: () => void;
  onSaved: (entry: Entry) => void;
}) {
  const [amount, setAmount] = useState(0);
  const [customerId, setCustomerId] = useState(id ?? "");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const customers = useLoad(
    useCallback(
      () => (id ? Promise.resolve<CustomerSummary[]>([]) : api.listCustomers()),
      [id],
    ),
  );
  const selectedBalance =
    balance ?? customers.data?.find((c) => c.id === customerId)?.balance ?? 0;
  const [localNow] = useState(() =>
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16),
  );
  return (
    <Sheet title={kind === "credit" ? "Ghi nợ" : "Nhận tiền"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const parsed = CreateEntry.safeParse({
            customerId,
            kind,
            amount,
            items,
            note: f.get("note") || null,
            occurredAt: new Date(String(f.get("date"))).toISOString(),
            source: "manual",
          });
          if (!parsed.success) {
            setError("Bạn kiểm tra khách, số tiền, món hàng và thời điểm nhé.");
            return;
          }
          setBusy(true);
          try {
            onSaved(await api.createEntry(parsed.data));
            onClose();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {!id && (
          <label>
            Chọn khách
            <select
              aria-label="Chọn khách"
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Chọn khách ghi sổ</option>
              {customers.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {formatVnd(c.balance)}
                </option>
              ))}
            </select>
          </label>
        )}
        {customers.error && (
          <p className="error" role="alert">
            {customers.error}
          </p>
        )}
        <MoneyInput value={amount} onChange={setAmount} />
        {kind === "payment" && selectedBalance > 0 && (
          <button
            className="pay-all"
            type="button"
            onClick={() => setAmount(selectedBalance)}
          >
            Trả hết {formatVnd(selectedBalance)}
          </button>
        )}
        <details className="entry-details">
          <summary>
            <ShoppingBag size={19} aria-hidden="true" /> Thêm món, ghi chú, thời
            điểm
          </summary>
          <div className="stack">
            {kind === "credit" && (
              <>
                <h3>Món hàng (không bắt buộc)</h3>
                {items.map((item, i) => (
                  <fieldset className="stack" key={i}>
                    <label>
                      Tên món
                      <input
                        required
                        value={item.name}
                        maxLength={80}
                        onChange={(e) =>
                          setItems(
                            items.map((v, j) =>
                              j === i ? { ...v, name: e.target.value } : v,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Số lượng
                      <input
                        required
                        type="number"
                        min="0.01"
                        max="10000"
                        step="any"
                        value={item.qty}
                        onChange={(e) =>
                          setItems(
                            items.map((v, j) =>
                              j === i
                                ? { ...v, qty: Number(e.target.value) }
                                : v,
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Đơn giá (không bắt buộc)
                      <input
                        inputMode="numeric"
                        value={item.unitPrice ?? ""}
                        onChange={(e) =>
                          setItems(
                            items.map((v, j) =>
                              j === i
                                ? {
                                    ...v,
                                    unitPrice: e.target.value
                                      ? Number(
                                          e.target.value.replace(/\D/g, ""),
                                        )
                                      : undefined,
                                  }
                                : v,
                            ),
                          )
                        }
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, j) => j !== i))}
                    >
                      Bỏ món
                    </button>
                  </fieldset>
                ))}
                <button
                  type="button"
                  disabled={items.length >= 50}
                  onClick={() => setItems([...items, { name: "", qty: 1 }])}
                >
                  <Plus size={18} aria-hidden="true" /> Thêm món
                </button>
              </>
            )}
            <label>
              Ghi chú
              <input name="note" maxLength={200} />
            </label>
            <label>
              Thời điểm
              <input
                name="date"
                type="datetime-local"
                defaultValue={localNow}
                required
              />
            </label>
          </div>
        </details>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="sheet-submit">
          <button
            className={kind === "credit" ? "primary" : "paid-button"}
            disabled={busy || amount <= 0 || !customerId}
          >
            {busy
              ? "Đang lưu…"
              : `Lưu ${kind === "credit" ? "ghi nợ" : "nhận tiền"}`}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
