"use client";
import { useEffect, useId, useState } from "react";
import { CheckCircle2, Undo2, Wallet, X } from "lucide-react";
import type {
  CapitalSource,
  CapitalSummary,
  UpdateCapital,
} from "@/lib/contracts";
import { round3 } from "@/lib/client/round3";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
import { calendarToday } from "@/lib/core/calendar";
import {
  capitalSources,
  capitalSummary,
  parseCapitalInput,
} from "@/lib/core/capital";
import { formatVnd } from "@/lib/core/format";
import "./capital.css";

/** "1500000" -> "1.500.000" (chỉ chữ số). */
export const groupDigits = (raw: string) =>
  raw
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const toInput = (s: CapitalSource): UpdateCapital["sources"][number] => ({
  id: s.id,
  kind: s.kind,
  label: s.label,
  amount: s.amount,
  monthlyRate: s.monthlyRate,
  dueDate: s.dueDate,
  note: s.note,
});

/** Ô KPI "Nguồn vốn" trên Tổng quan: xem số vốn, bấm Sửa để nhập 1 số và Lưu. */
export function CapitalTile({
  summary,
  canWrite,
  onSummary,
}: {
  summary: CapitalSummary | null;
  canWrite: boolean;
  onSummary: (s: CapitalSummary) => void;
}) {
  const uid = useId();
  const total = summary?.totalCapital ?? 0;
  const has = !!summary?.sources.length;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ previous: CapitalSource[] } | null>(
    null,
  );
  useEffect(() => {
    if (!toast || busy) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast, busy]);

  // Tính lại tại chỗ để hiện ngay (server trả kết quả chuẩn sau).
  const optimistic = (
    sources: UpdateCapital["sources"],
  ): CapitalSummary | null =>
    summary &&
    capitalSummary(
      sources.map((s, i) => ({
        id: s.id ?? "draft-" + i,
        kind: s.kind,
        label: s.label,
        amount: s.amount,
        monthlyRate: s.monthlyRate,
        dueDate: s.dueDate,
        note: s.note,
        updatedAt: new Date().toISOString(),
      })),
      {
        cash: summary.cashOnHand,
        bank: 0,
        totalPayable: summary.totalPayable,
        totalOutstanding: summary.totalOutstanding,
        dueWithin7Days: summary.week.pay,
        collectWithin7Days: summary.week.collect,
      },
      calendarToday(),
    );

  async function put(sources: UpdateCapital["sources"]) {
    const previous = summary;
    const guess = optimistic(sources);
    if (guess) onSummary(guess);
    try {
      onSummary(await round3.saveCapital({ sources }));
      ledgerChanged();
      return true;
    } catch (e) {
      if (previous) onSummary(previous);
      setError(
        e instanceof Error && e.message
          ? "Chưa lưu được: " + e.message
          : "Chưa lưu được. Anh/chị thử lại nhé.",
      );
      return false;
    }
  }

  function start() {
    setValue(has ? groupDigits(String(total)) : "");
    setError("");
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseCapitalInput(value);
    if ("error" in parsed) return setError(parsed.error);
    setError("");
    const previous = summary?.sources ?? [];
    setBusy(true);
    const ok = await put(capitalSources(parsed.amount));
    setBusy(false);
    if (ok) {
      setEditing(false);
      setToast({ previous });
    }
  }

  async function undo() {
    if (!toast) return;
    setBusy(true);
    const ok = await put(toast.previous.map(toInput));
    setBusy(false);
    if (ok) setToast(null);
  }

  return (
    <>
      <div
        className={"card ov-kpi cap-tile" + (editing ? " open" : "")}
        id="nguon-von"
        data-testid="capital-tile"
      >
        <span className="ov-kpi-label" id={uid + "-label"}>
          <span className="ov-ico ov-ico-cap" aria-hidden="true">
            <Wallet size={22} />
          </span>
          Tiền vốn của tiệm
        </span>
        {editing ? (
          <form className="cap-form" onSubmit={(e) => void save(e)}>
            <label className="cap-field">
              <span>Vốn đang có (đ)</span>
              <input
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                value={value}
                placeholder="VD: 50.000.000"
                aria-invalid={!!error}
                aria-describedby={error ? uid + "-err" : undefined}
                onChange={(e) => setValue(groupDigits(e.target.value))}
                onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
              />
            </label>
            {(summary?.sources.length ?? 0) > 1 && !error && (
              <small className="cap-hint">
                Đang có {summary!.sources.length} khoản — lưu sẽ gộp thành 1 số.
              </small>
            )}
            {error && (
              <small className="cap-error" id={uid + "-err"} role="alert">
                {error}
              </small>
            )}
            <span className="cap-buttons">
              <button type="submit" className="primary" disabled={busy}>
                Lưu
              </button>
              <button type="button" onClick={() => setEditing(false)}>
                Huỷ
              </button>
            </span>
          </form>
        ) : (
          <>
            <strong
              className={"ov-kpi-value" + (!has ? " cap-missing" : "")}
              data-testid="capital-total"
            >
              {has ? formatVnd(total) : "Chưa nhập tiền vốn"}
            </strong>
            <span className="ov-kpi-sub">
              {has
                ? "Tiền vốn đang có để buôn bán"
                : "Nhập số tiền vốn bạn đang có để buôn bán"}
            </span>
            {canWrite && (
              <button type="button" className="cap-edit" onClick={start}>
                {has ? "Sửa tiền vốn" : "Nhập tiền vốn"}
              </button>
            )}
          </>
        )}
      </div>
      {toast && (
        <aside className="toast" aria-label="Thông báo tiền vốn">
          <div className="row">
            <p role="status">
              <CheckCircle2 size={20} aria-hidden="true" /> Đã lưu tiền vốn
            </p>
            <button
              className="icon-button"
              aria-label="Đóng thông báo"
              onClick={() => setToast(null)}
            >
              <X size={20} />
            </button>
          </div>
          <button disabled={busy} onClick={() => void undo()}>
            <Undo2 size={18} aria-hidden="true" /> Hoàn tác
          </button>
        </aside>
      )}
    </>
  );
}
