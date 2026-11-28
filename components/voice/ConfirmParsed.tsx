"use client";
import { useCallback, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  CreateCustomer,
  CreateEntry,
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
  const all = useLoad(useCallback(() => api.listCustomers(), []));
  const options = [
    ...candidates,
    ...(all.data ?? []).filter((c) => !candidates.some((v) => v.id === c.id)),
  ];
  const review = parsed.confidence < 0.6 || warnings.length > 0;
  return (
    <section data-testid="voice-confirmation">
      <blockquote className="heard-sentence">“{transcript}”</blockquote>
      <h3>Kiểm tra 3 điều rồi lưu nhé</h3>
      {review && (
        <p className="warning" id="parse-review">
          {warnings.length
            ? warnings.join(" ")
            : "Chưa chắc câu vừa nghe. Bạn kiểm tra khách, Nợ/Trả và số tiền nhé."}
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
            });
            let id = customer;
            let savedName = options.find((c) => c.id === id)?.name ?? name;
            if (id === "new") {
              const c = await api.createCustomer(
                CreateCustomer.parse({ name }),
              );
              id = c.id;
              savedName = c.name;
              setCustomer(id);
              setName(c.name);
            }
            const entry = await api.createEntry(
              CreateEntry.parse({
                customerId: id,
                kind,
                amount,
                items: parsed.items,
                source: "voice",
              }),
            );
            onSaved(entry, savedName);
          } catch (e) {
            setError(
              (e as Error).name === "ZodError"
                ? "Bạn kiểm tra tên khách, số tiền và món hàng nhé."
                : (e as Error).message,
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className={`confirm-field ${review ? "needs-review" : ""}`}>
          <label>
            Khách
            <select
              aria-label="Khách xác nhận"
              aria-describedby={review ? "parse-review" : undefined}
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
            >
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="new">Tạo khách mới</option>
            </select>
          </label>
          {customer === "new" && (
            <label>
              Tên khách mới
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
          <span>Nợ / Trả</span>
          <div className="chips">
            <button
              type="button"
              aria-pressed={kind === "credit"}
              onClick={() => setKind("credit")}
            >
              Nợ
            </button>
            <button
              type="button"
              aria-pressed={kind === "payment"}
              onClick={() => setKind("payment")}
            >
              Trả
            </button>
          </div>
        </div>
        <div className={`confirm-field ${review ? "needs-review" : ""}`}>
          <MoneyInput keypad={false} value={amount} onChange={setAmount} />
        </div>
        {parsed.items.map((item, i) => (
          <p key={i}>
            {item.qty} × {item.name}
          </p>
        ))}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-submit">
          <button className="primary" disabled={busy || amount <= 0}>
            Lưu
          </button>
        </div>
        <button type="button" disabled={busy} onClick={onRetry}>
          <RotateCcw size={20} aria-hidden="true" /> Nói lại
        </button>
      </form>
    </section>
  );
}
