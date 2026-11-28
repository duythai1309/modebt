"use client";
import { useCallback, useRef, useState } from "react";
import { Mic, Plus } from "lucide-react";
import { CreateEntry, type Entry, type EntryKind } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { normalizeVi } from "@/lib/core/vi";
import { formatDay, formatVnd } from "@/lib/core/format";
import { increase } from "@/lib/client/display";
import { Sheet } from "@/components/ui/Sheet";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { QuickEntry } from "@/components/home/QuickEntry";
export function EntrySheet({
  id,
  kind,
  onClose,
  onSaved,
}: {
  id?: string;
  kind: EntryKind;
  balance?: number;
  onClose: () => void;
  onSaved: (entry: Entry, name?: string) => void;
}) {
  const [type, setType] = useState(kind);
  const [partyId, setPartyId] = useState(id ?? "");
  const [query, setQuery] = useState("");
  const [amount, setAmount] = useState(0);
  const [voice, setVoice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [customDue, setCustomDue] = useState(false);
  const [dueChoice, setDueChoice] = useState(15);
  const [base] = useState(() => new Date());
  const dateRef = useRef<HTMLInputElement>(null);
  const toDay = (d: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
      new Date(base.getTime() + d * 86400000),
    );
  const [dueDate, setDueDate] = useState(() => toDay(15));
  const [localNow] = useState(() =>
    new Date(base.getTime() - base.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16),
  );
  const parties = useLedgerLoad(
    useCallback(async () => {
      const [cs, ss] = await Promise.all([
        api.listCustomers(),
        api.listCustomers({ role: "supplier" }),
      ]);
      return [...cs, ...ss];
    }, []),
  );
  const supplier = type === "purchase" || type === "payout";
  const role = supplier ? "supplier" : "customer";
  const available = parties.data?.filter((c) => c.role === role) ?? [];
  const selected = available.find((c) => c.id === partyId);
  const matches = available
    .filter((c) => normalizeVi(c.name).includes(normalizeVi(query)))
    .slice(0, 4);
  function chooseType(next: EntryKind) {
    setType(next);
    setQuery("");
    if ((next === "purchase" || next === "payout") !== supplier) setPartyId("");
    setError("");
  }
  const predicted =
    (selected?.balance ?? 0) + (increase(type) ? amount : -amount);
  const amountLabel =
    type === "purchase"
      ? "Tiền hàng nhập chịu"
      : type === "payout"
        ? "Số tiền đã trả"
        : type === "payment"
          ? "Số tiền nhận"
          : "Số tiền bán chịu";
  return (
    <Sheet title="Ghi giao dịch tại quầy" onClose={onClose}>
      <div data-testid="quick-entry-sheet">
        {voice ? (
          <>
            <button className="text-button" onClick={() => setVoice(false)}>
              Nhập bằng bàn phím
            </button>
            <QuickEntry onDone={onClose} />
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const p = CreateEntry.safeParse({
                customerId: partyId,
                kind: type,
                amount,
                source: "manual",
                items: String(f.get("items") ?? "")
                  .split(",")
                  .map((n) => n.trim())
                  .filter(Boolean)
                  .map((name) => ({ name, qty: 1 })),
                note: f.get("note") || null,
                occurredAt: new Date(String(f.get("date"))).toISOString(),
                dueDate: type === "purchase" ? dueDate : null,
              });
              if (!p.success || !selected) {
                setError("Bạn chọn đối tác và kiểm tra số tiền, hạn trả nhé.");
                return;
              }
              setBusy(true);
              try {
                onSaved(await api.createEntry(p.data), selected.name);
                onClose();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div
              className="segmented entry-types"
              role="group"
              aria-label="Loại giao dịch"
            >
              {(
                [
                  ["credit", "Khách mua chịu"],
                  ["payment", "Nhận tiền"],
                  ["purchase", "Nhập hàng chịu"],
                ] as const
              ).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={type === value}
                  onClick={() => chooseType(value)}
                >
                  {label}
                </button>
              ))}
              {type === "payout" && (
                <button type="button" className="payout-type" aria-pressed>
                  Đã trả nhà cung cấp
                </button>
              )}
            </div>
            <label>
              {supplier ? "Nhà cung cấp" : "Khách"}
              <select
                aria-label={supplier ? "Chọn nhà cung cấp" : "Chọn khách"}
                required
                value={selected?.id ?? ""}
                onChange={(e) => {
                  setPartyId(e.target.value);
                  setQuery("");
                }}
              >
                <option value="">
                  Chọn {supplier ? "nhà cung cấp" : "khách hàng"}
                </option>
                {available.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <p className="muted">
                {supplier ? "Cần trả" : "Chưa thanh toán"}{" "}
                {formatVnd(selected.balance)}
              </p>
            )}
            <div className="recent-customers">
              <span className="muted">Gần đây:</span>
              {matches
                .filter((c) => c.id !== partyId)
                .slice(0, 3)
                .map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    data-testid={`recent-customer-${c.id}`}
                    onClick={() => setPartyId(c.id)}
                  >
                    {c.name}
                  </button>
                ))}
              <button
                type="button"
                className="text-button"
                onClick={() => setAdding(!adding)}
              >
                <Plus size={16} aria-hidden="true" />
                {supplier ? "Nhà cung cấp mới" : "Khách mới"}
              </button>
            </div>
            {adding && (
              <div className="stack">
                <label>
                  Tên {supplier ? "nhà cung cấp" : "khách mới"}
                  <input
                    maxLength={60}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Gõ tên đầy đủ"
                  />
                </label>
                <button
                  type="button"
                  disabled={!query.trim() || busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const c = await api.createCustomer({ name: query, role });
                      await parties.refresh();
                      setPartyId(c.id);
                      setAdding(false);
                      setQuery("");
                      ledgerChanged();
                    } catch {
                      setError("Chưa thêm được đối tác. Bạn thử lại nhé.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Thêm vào sổ
                </button>
              </div>
            )}
            <div>
              <MoneyInput
                value={amount}
                onChange={setAmount}
                label={amountLabel}
              />
              <p className="muted">Gõ “85k” cũng hiểu</p>
            </div>
            {type === "payment" && selected && selected.balance > 0 && (
              <button
                type="button"
                className="paid-button"
                onClick={() => setAmount(selected.balance)}
              >
                Nhận đủ {formatVnd(selected.balance)}
              </button>
            )}
            {type === "payout" && selected && selected.balance > 0 && (
              <button
                type="button"
                className="paid-button"
                onClick={() => setAmount(selected.balance)}
              >
                Trả đủ {formatVnd(selected.balance)}
              </button>
            )}
            {type === "purchase" && (
              <div className="stack">
                <strong>Hạn trả</strong>
                <div className="chips">
                  {[7, 15, 30].map((d) => (
                    <button
                      type="button"
                      key={d}
                      aria-pressed={!customDue && dueChoice === d}
                      onClick={() => {
                        setDueChoice(d);
                        setCustomDue(false);
                        setDueDate(toDay(d));
                      }}
                    >
                      {d} ngày
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={customDue}
                    onClick={() => {
                      setCustomDue(true);
                      setTimeout(() => dateRef.current?.focus(), 0);
                    }}
                  >
                    Chọn ngày
                  </button>
                </div>
                {customDue && (
                  <label>
                    Ngày đến hạn
                    <input
                      ref={dateRef}
                      type="date"
                      value={dueDate}
                      required
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                  </label>
                )}
                <p className="muted">
                  Hạn: {formatDay(dueDate)} · nhắc bạn trước 2 ngày
                </p>
              </div>
            )}
            <details className="entry-details">
              <summary>Món hàng, ghi chú, ngày ghi (không bắt buộc)</summary>
              <div className="stack">
                <label>
                  Món hàng
                  <input
                    name="items"
                    placeholder="Mì gói, nước ngọt"
                    maxLength={200}
                  />
                </label>
                <label>
                  Ghi chú
                  <input name="note" maxLength={200} />
                </label>
                <label>
                  Ngày ghi
                  <input
                    name="date"
                    type="datetime-local"
                    defaultValue={localNow}
                    required
                  />
                </label>
              </div>
            </details>
            <p className="entry-preview">
              {formatVnd(selected?.balance ?? 0)} {increase(type) ? "+" : "−"}{" "}
              {formatVnd(amount)} · {supplier ? "Cần trả" : "Còn phải thu"}{" "}
              <strong
                className={supplier ? "payable" : "debt"}
                data-testid="entry-preview"
              >
                {formatVnd(predicted)}
              </strong>
              {type === "purchase" ? ` · hạn ${formatDay(dueDate)}` : ""}
            </p>
            {parties.error && (
              <p className="error" role="alert">
                {parties.error}
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="actions">
              <button type="button" onClick={() => setVoice(true)}>
                <Mic size={18} aria-hidden="true" />
                Nói thay gõ
              </button>
              <span className="muted">
                <kbd>Esc</kbd> đóng
              </span>
            </div>
            <div className="sheet-submit">
              <button
                data-testid="entry-save"
                className="primary"
                disabled={busy || amount <= 0 || !selected}
              >
                {busy
                  ? "Đang lưu…"
                  : type === "purchase"
                    ? "Ghi nhập hàng chịu"
                    : type === "payout"
                      ? "Xác nhận đã trả"
                      : type === "payment"
                        ? "Xác nhận nhận tiền"
                        : `Ghi sổ${selected ? ` cho ${selected.name}` : ""}`}{" "}
                <kbd>Enter</kbd>
              </button>
            </div>
          </form>
        )}
      </div>
    </Sheet>
  );
}
