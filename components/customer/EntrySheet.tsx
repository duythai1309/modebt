import { useCallback, useState } from "react";
import { Plus, ShoppingBag, Mic, Search } from "lucide-react";
import {
  CreateEntry,
  CreateCustomer,
  type EntryKind,
  type Entry,
  type Item,
  type CustomerSummary,
} from "@/lib/contracts";
import { QuickEntry } from "@/components/home/QuickEntry";
import { normalizeVi } from "@/lib/core/vi";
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
  onSaved: (entry: Entry, name?: string) => void;
}) {
  const [entryKind, setEntryKind] = useState(kind);
  const [mode, setMode] = useState<"manual" | "voice">("manual");
  const [picking, setPicking] = useState(!id);
  const [query, setQuery] = useState("");
  const [created, setCreated] = useState<CustomerSummary>();
  const [amount, setAmount] = useState(0);
  const [customerId, setCustomerId] = useState(id ?? "");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const customers = useLoad(useCallback(() => api.listCustomers(), []));
  const available = created
    ? [created, ...(customers.data ?? []).filter((c) => c.id !== created.id)]
    : (customers.data ?? []);
  const selected = available.find((c) => c.id === customerId);
  const matches = available
    .filter((c) => normalizeVi(c.name).includes(normalizeVi(query)))
    .slice(0, 6);
  const selectedBalance = balance ?? selected?.balance ?? 0;
  const [localNow] = useState(() =>
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16),
  );
  return (
    <Sheet title="Ghi sổ nhanh" onClose={onClose}>
      <div data-testid="quick-entry-sheet">
        <div className="chips segmented entry-tabs" aria-label="Cách ghi sổ">
          <button
            type="button"
            aria-pressed={mode === "manual" && entryKind === "credit"}
            onClick={() => {
              setMode("manual");
              setEntryKind("credit");
            }}
          >
            Nợ
          </button>
          <button
            type="button"
            aria-pressed={mode === "manual" && entryKind === "payment"}
            onClick={() => {
              setMode("manual");
              setEntryKind("payment");
            }}
          >
            Trả
          </button>
          <button
            type="button"
            aria-pressed={mode === "voice"}
            onClick={() => setMode("voice")}
          >
            <Mic size={18} aria-hidden="true" /> Nói
          </button>
        </div>
        {mode === "voice" ? (
          <QuickEntry onDone={onClose} />
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const parsed = CreateEntry.safeParse({
                customerId,
                kind: entryKind,
                amount,
                items,
                note: f.get("note") || null,
                occurredAt: new Date(String(f.get("date"))).toISOString(),
                source: "manual",
              });
              if (!parsed.success) {
                setError(
                  "Bạn kiểm tra khách, số tiền, món hàng và thời điểm nhé.",
                );
                return;
              }
              setBusy(true);
              try {
                onSaved(await api.createEntry(parsed.data), selected?.name);
                onClose();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {!id && picking ? (
              <section className="customer-picker">
                <div className="search-box">
                  <Search size={19} aria-hidden="true" />
                  <input
                    aria-label="Tìm khách ghi sổ"
                    value={query}
                    maxLength={60}
                    placeholder="Tìm hoặc thêm tên khách"
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <p className="muted">
                  {query ? "Kết quả tìm" : "Khách gần đây / nợ nhiều"}
                </p>
                <div className="recent-customers" aria-label="Khách gần đây">
                  {matches.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      data-testid={`recent-customer-${c.id}`}
                      aria-pressed={customerId === c.id}
                      onClick={() => {
                        setCustomerId(c.id);
                        setPicking(false);
                      }}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
                {query.trim() &&
                  !available.some(
                    (c) => normalizeVi(c.name) === normalizeVi(query),
                  ) && (
                    <button
                      type="button"
                      className="soft-button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const c = await api.createCustomer(
                            CreateCustomer.parse({ name: query }),
                          );
                          setCreated({
                            ...c,
                            balance: 0,
                            oldestUnpaidAt: null,
                            lastPaymentAt: null,
                            risk: {
                              level: "low",
                              score: 0,
                              reasons: [],
                              explanation: "",
                            },
                          });
                          setCustomerId(c.id);
                          setPicking(false);
                          setQuery("");
                          void customers.refresh();
                          window.dispatchEvent(new Event("ledger-updated"));
                        } catch {
                          setError(
                            "Chưa thêm được khách. Bạn kiểm tra tên và thử lại nhé.",
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Tạo khách mới: {query.trim()}
                    </button>
                  )}
                {selected && (
                  <p className="selected-customer">
                    Khách: <strong>{selected.name}</strong>
                  </p>
                )}
              </section>
            ) : !id && selected ? (
              <button
                className="selected-customer"
                type="button"
                onClick={() => setPicking(true)}
              >
                Khách: {selected.name} · Đổi khách
              </button>
            ) : null}
            {customers.error && (
              <p className="error" role="alert">
                {customers.error}
              </p>
            )}
            <MoneyInput value={amount} onChange={setAmount} />
            {entryKind === "payment" && selectedBalance > 0 && (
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
                <ShoppingBag size={19} aria-hidden="true" /> Thêm món, ghi chú,
                thời điểm
              </summary>
              <div className="stack">
                {entryKind === "credit" && (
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
                          onClick={() =>
                            setItems(items.filter((_, j) => j !== i))
                          }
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
                data-testid="entry-save"
                className={entryKind === "credit" ? "primary" : "paid-button"}
                disabled={busy || amount <= 0 || !customerId}
              >
                {busy
                  ? "Đang lưu…"
                  : `Lưu ${entryKind === "credit" ? "ghi nợ" : "nhận tiền"}`}
              </button>
            </div>
          </form>
        )}
      </div>
    </Sheet>
  );
}
