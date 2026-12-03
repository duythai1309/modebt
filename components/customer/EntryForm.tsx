"use client";
import { useCallback, useRef, useState } from "react";
import { Keyboard, Mic, Plus } from "lucide-react";
import {
  CreateEntry,
  type Entry,
  type EntryKind,
  type ParseEntryResponse,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { normalizeVi } from "@/lib/core/vi";
import { formatDay, formatVnd } from "@/lib/core/format";
import { increase } from "@/lib/client/display";
import { Sheet } from "@/components/ui/Sheet";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { QuickEntry } from "@/components/home/QuickEntry";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { ENTRY_SHEETS, voiceEntryDraft } from "@/lib/client/entry-draft";
import "./entry.css";
export function EntryForm({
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
  const type = kind;
  const meta = ENTRY_SHEETS[kind];
  const { canWrite } = useLedgerActions();
  const writing = useRef(false);
  const [spoken, setSpoken] = useState("");
  const [voiceWarnings, setVoiceWarnings] = useState<string[]>([]);
  const [voiceItems, setVoiceItems] = useState<
    ParseEntryResponse["parsed"]["items"]
  >([]);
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
  const predicted =
    (selected?.balance ?? 0) + (increase(type) ? amount : -amount);
  function applyVoice(result: ParseEntryResponse, transcript: string) {
    const draft = voiceEntryDraft(kind, result, parties.data ?? [], partyId);
    if (!draft.ok) return draft.error;
    setPartyId(draft.partyId);
    setQuery(draft.newPartyName);
    setAdding(!!draft.newPartyName);
    setAmount(draft.amount ?? 0);
    setVoiceItems(draft.items);
    if (draft.dueDate) {
      setDueDate(draft.dueDate);
      setCustomDue(true);
    }
    setVoiceWarnings(draft.warnings);
    setSpoken(transcript);
    setVoice(false);
    setError("");
  }
  return (
    <Sheet title={meta.title} onClose={onClose}>
      <div
        className="entry-screen"
        data-testid="quick-entry-sheet"
        data-entry-kind={kind}
      >
        <button
          type="button"
          className="entry-voice-toggle"
          data-testid="entry-voice"
          aria-expanded={voice}
          onClick={() => setVoice(!voice)}
          disabled={!canWrite || busy}
        >
          {voice ? (
            <Keyboard size={22} aria-hidden="true" />
          ) : (
            <Mic size={22} aria-hidden="true" />
          )}
          {voice ? "Nhập bằng bàn phím" : "Nói thay gõ"}
        </button>
        {!canWrite && (
          <p role="alert">Bạn chỉ có quyền xem sổ, chưa thể ghi khoản mới.</p>
        )}
        {voice ? (
          <QuickEntry
            onDone={onClose}
            onParsed={applyVoice}
            example={
              kind === "purchase"
                ? "nhập Đại lý nước giải khát Thành Công 600k hẹn 15 ngày"
                : kind === "payout"
                  ? "trả Đại lý nước giải khát Thành Công 200k"
                  : kind === "payment"
                    ? "Quán cơm Bình Dân trả 70k"
                    : "Quán cơm Bình Dân lấy 2 gói mì 85k"
            }
          />
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!canWrite || writing.current) return;
              const f = new FormData(e.currentTarget);
              const p = CreateEntry.safeParse({
                customerId: partyId,
                kind: type,
                amount,
                source: spoken ? "voice" : "manual",
                items: spoken
                  ? voiceItems
                  : String(f.get("items") ?? "")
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
              writing.current = true;
              setBusy(true);
              try {
                onSaved(await api.createEntry(p.data), selected.name);
                onClose();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                writing.current = false;
                setBusy(false);
              }
            }}
          >
            {spoken && (
              <div className="entry-heard" data-testid="entry-voice-review">
                <p>
                  <b>Vừa nghe:</b> “{spoken}”
                </p>
                <p>Bạn kiểm tra thông tin bên dưới rồi bấm xác nhận để lưu.</p>
                {voiceWarnings.map((warning, i) => (
                  <p className="warning" key={i}>
                    {warning}
                  </p>
                ))}
              </div>
            )}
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
            <div className="entry-party-summary">
              {selected && (
                <p className="muted">
                  {supplier ? "Cần trả" : "Chưa thanh toán"}{" "}
                  {formatVnd(selected.balance)}
                </p>
              )}
              <button
                type="button"
                className="text-button"
                onClick={() => setAdding(!adding)}
                disabled={!canWrite || busy}
              >
                <Plus size={16} aria-hidden="true" />
                {supplier ? "Nhà cung cấp mới" : "Khách mới"}
              </button>
            </div>
            {!selected && (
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
              </div>
            )}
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
                  disabled={!query.trim() || busy || !canWrite}
                  onClick={async () => {
                    if (!canWrite || writing.current) return;
                    writing.current = true;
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
                      writing.current = false;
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
                label={meta.amount}
              />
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
                <div className="chips entry-due-choices">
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
                <p className="muted">Hạn trả: {formatDay(dueDate)}</p>
              </div>
            )}
            <details className="entry-details">
              <summary>
                {type === "credit" || type === "purchase"
                  ? "Món hàng, ghi chú, ngày ghi (không bắt buộc)"
                  : "Ghi chú, ngày ghi (không bắt buộc)"}
              </summary>
              <div className="stack">
                {spoken
                  ? voiceItems.length > 0 && (
                      <div>
                        <b>Món hàng vừa nghe</b>
                        <ul>
                          {voiceItems.map((item, i) => (
                            <li key={i}>
                              {item.qty} × {item.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  : (type === "credit" || type === "purchase") && (
                      <label>
                        Món hàng
                        <input
                          name="items"
                          placeholder="Mì gói, nước ngọt"
                          maxLength={200}
                        />
                      </label>
                    )}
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
              {formatVnd(amount)} · {meta.preview}{" "}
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
            <p className="entry-shortcut">
              <kbd>Esc</kbd> đóng
            </p>
            <div className="sheet-submit">
              <button
                data-testid="entry-save"
                className="primary"
                disabled={busy || !canWrite || amount <= 0 || !selected}
              >
                {busy ? "Đang lưu…" : meta.confirm} <kbd>Enter</kbd>
              </button>
            </div>
          </form>
        )}
      </div>
    </Sheet>
  );
}
