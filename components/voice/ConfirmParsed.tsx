"use client";
import { useCallback, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  CreateCustomer,
  CreateEntry,
  type EntryKind,
  type ParseEntryResponse,
  type Entry,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { MoneyInput } from "@/components/ui/MoneyInput";
export function ConfirmParsed({
  result,
  transcript,
  onRetry,
  onSaved,
}: {
  result: ParseEntryResponse;
  transcript: string;
  onRetry: () => void;
  onSaved: (e: Entry, name: string) => void;
}) {
  const { parsed, candidates, warnings } = result;
  const [customer, setCustomer] = useState(candidates[0]?.id ?? "new");
  const [name, setName] = useState(parsed.customerName ?? "");
  const [kind, setKind] = useState(parsed.kind);
  const [amount, setAmount] = useState(parsed.amount ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const supplier = kind === "purchase" || kind === "payout";
  const role = supplier ? "supplier" : "customer";
  const all = useLoad(useCallback(() => api.listCustomers({ role }), [role]));
  const options = all.data ?? [];
  const review = parsed.confidence < 0.6 || warnings.length > 0;
  const [dueDate, setDueDate] = useState(() => {
    const days = Number(transcript.match(/hẹn\s*(\d+)\s*ngày/i)?.[1] ?? 15);
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date(Date.now() + days * 86400000));
  });
  return (
    <section data-testid="voice-confirmation">
      <blockquote className="heard-sentence">“{transcript}”</blockquote>
      <h3>Kiểm tra thông tin rồi lưu nhé</h3>
      {review && (
        <p className="warning" id="parse-review">
          {warnings.length
            ? warnings.join(" ")
            : "Chưa chắc câu vừa nghe. Bạn kiểm tra đối tác, giao dịch và số tiền nhé."}
        </p>
      )}
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            CreateEntry.omit({ customerId: true }).parse({
              kind,
              amount,
              items: parsed.items,
              source: "voice",
              dueDate: kind === "purchase" ? dueDate : null,
            });
            let id = customer;
            let savedName = options.find((c) => c.id === id)?.name ?? name;
            if (id === "new") {
              const c = await api.createCustomer(
                CreateCustomer.parse({ name, role }),
              );
              id = c.id;
              savedName = c.name;
              setCustomer(c.id);
            }
            const entry = await api.createEntry({
              customerId: id,
              kind,
              amount,
              items: parsed.items,
              source: "voice",
              dueDate: kind === "purchase" ? dueDate : null,
            });
            onSaved(entry, savedName);
          } catch {
            setError(
              "Bạn kiểm tra tên đối tác, loại giao dịch, số tiền và hạn trả nhé.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className={`confirm-field ${review ? "needs-review" : ""}`}>
          <label>
            {supplier ? "Nhà cung cấp" : "Khách"}
            <select
              aria-label="Đối tác xác nhận"
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
            >
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="new">Tạo tên mới</option>
            </select>
          </label>
          {customer === "new" && (
            <label>
              Tên đối tác mới
              <input
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
        </div>
        <div className={`confirm-field ${review ? "needs-review" : ""}`}>
          <label>
            Loại giao dịch
            <select
              aria-label="Loại giao dịch"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as EntryKind);
                setCustomer("new");
              }}
            >
              <option value="credit">Khách mua chịu</option>
              <option value="payment">Khách trả nợ</option>
              <option value="purchase">Nhập hàng trả sau</option>
              <option value="payout">Đã trả nhà cung cấp</option>
            </select>
          </label>
        </div>
        <div className={`confirm-field ${review ? "needs-review" : ""}`}>
          <MoneyInput keypad={false} value={amount} onChange={setAmount} />
        </div>
        {kind === "purchase" && (
          <label>
            Hạn trả
            <input
              type="date"
              value={dueDate}
              required
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
        )}
        {parsed.items.map((i, n) => (
          <p key={n}>
            {i.qty} × {i.name}
          </p>
        ))}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-submit">
          <button className="primary" disabled={busy || amount <= 0}>
            Lưu giao dịch
          </button>
        </div>
        <button type="button" disabled={busy} onClick={onRetry}>
          <RotateCcw size={20} aria-hidden="true" />
          Nói lại
        </button>
      </form>
    </section>
  );
}
