"use client";
import { useEffect, useId, useState } from "react";
import { CheckCircle2, Plus, Trash2, Undo2, X } from "lucide-react";
import type {
  CapitalKind,
  CapitalSource,
  CapitalSummary,
  UpdateCapital,
} from "@/lib/contracts";
import { round3 } from "@/lib/client/round3";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
import { calendarToday } from "@/lib/core/calendar";
import {
  CAPITAL_KIND_LABEL,
  capitalSummary,
  sourceInterest,
} from "@/lib/core/capital";
import { formatVnd } from "@/lib/core/format";
import "./capital.css";

const KINDS = Object.keys(CAPITAL_KIND_LABEL) as CapitalKind[];
const MAX = 20;
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
/** "1500000" -> "1.500.000" (chỉ chữ số). */
export const groupDigits = (raw: string) =>
  raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

type Draft = {
  key: string;
  id?: string;
  kind: CapitalKind;
  label: string;
  amount: string; // "1.000.000"
  rate: string; // "1,2"
  dueDate: string; // "" | YYYY-MM-DD
};
let seq = 0;
const toDraft = (s: CapitalSource): Draft => ({
  key: s.id,
  id: s.id,
  kind: s.kind,
  label: s.label,
  amount: groupDigits(String(s.amount)),
  rate: s.monthlyRate === null ? "" : String(s.monthlyRate).replace(".", ","),
  dueDate: s.dueDate ?? "",
});
const blank = (kind: CapitalKind): Draft => ({
  key: "new-" + ++seq,
  kind,
  label: kind === "owner" ? CAPITAL_KIND_LABEL.owner : "",
  amount: "",
  rate: "",
  dueDate: "",
});
const toInput = (s: CapitalSource): UpdateCapital["sources"][number] => ({
  id: s.id,
  kind: s.kind,
  label: s.label,
  amount: s.amount,
  monthlyRate: s.monthlyRate,
  dueDate: s.dueDate,
  note: s.note,
});

/** Kiểm tra bản nháp; trả về danh sách gửi lên hoặc lỗi theo dòng. */
export function parseDrafts(drafts: Draft[]) {
  const errors: Record<string, string> = {};
  const sources: UpdateCapital["sources"] = [];
  for (const d of drafts) {
    const label = d.label.trim();
    const amount = Number(d.amount.replace(/\D/g, ""));
    const rate = d.rate.trim() ? Number(d.rate.replace(",", ".")) : null;
    if (!label) errors[d.key] = "Nhập tên nguồn vốn";
    else if (label.length > 60) errors[d.key] = "Tên tối đa 60 ký tự";
    else if (!d.amount || !Number.isSafeInteger(amount) || amount > 10_000_000_000)
      errors[d.key] = "Nhập số tiền";
    else if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 10))
      errors[d.key] = "Lãi từ 0 đến 10%/tháng";
    const owner = d.kind === "owner";
    sources.push({
      ...(d.id ? { id: d.id } : {}),
      kind: d.kind,
      label,
      amount,
      monthlyRate: owner ? null : rate,
      dueDate: owner || !d.dueDate ? null : d.dueDate,
      note: null,
    });
  }
  return { errors, sources };
}

/** Thẻ KPI "Nguồn vốn" — bấm để mở panel chỉnh sửa. */
export function CapitalTile({
  summary,
  open,
  controls,
  onToggle,
}: {
  summary: CapitalSummary | null;
  open: boolean;
  controls: string;
  onToggle: () => void;
}) {
  const has = !!summary?.sources.length;
  const own = summary?.ownerShare ?? 0;
  return (
    <button
      type="button"
      className={"card ov-kpi cap-tile" + (open ? " open" : "")}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      data-testid="capital-tile"
    >
      <span className="ov-kpi-label">Nguồn vốn</span>
      <strong className="ov-kpi-value" data-testid="capital-total">
        {has ? formatVnd(summary!.totalCapital) : "Chưa nhập"}
      </strong>
      <span className="ov-kpi-sub">
        {has ? (
          <>
            Tự có {Math.round(own)}% · Vay {Math.round(100 - own)}%
            <br />
            Lãi ~{formatVnd(summary!.monthlyInterest)}/tháng
          </>
        ) : (
          "Thêm để AI tư vấn chính xác hơn"
        )}
      </span>
      {has && (
        <span className="cap-split" aria-hidden="true">
          <i className="own" style={{ flexGrow: own }} />
          <i className="loan" style={{ flexGrow: 100 - own }} />
        </span>
      )}
      <span className="ov-kpi-cta">{open ? "Đóng ↑" : has ? "Điều chỉnh →" : "Thêm nguồn vốn →"}</span>
    </button>
  );
}

/** Panel chỉnh sửa nguồn vốn ngay trên Tổng quan. Lưu lạc quan + hoàn tác. */
export function CapitalPanel({
  id,
  open,
  summary,
  canWrite,
  onSummary,
  onClose,
}: {
  id: string;
  open: boolean;
  summary: CapitalSummary | null;
  canWrite: boolean;
  onSummary: (s: CapitalSummary) => void;
  onClose: () => void;
}) {
  const uid = useId();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [shown, setShown] = useState(false);
  if (open !== shown) {
    // Mỗi lần mở: bắt đầu từ số đã lưu (chưa có dòng nào thì gợi ý sẵn dòng vốn tự có).
    setShown(open);
    if (open) {
      setDrafts(summary?.sources.length ? summary.sources.map(toDraft) : canWrite ? [blank("owner")] : []);
      setErrors({});
      setFailure("");
    }
  }
  const [toast, setToast] = useState<{ previous: CapitalSource[] } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!toast || busy) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast, busy]);

  const update = (key: string, patch: Partial<Draft>) =>
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  // Tính lại tại chỗ với số sổ hiện có để hiển thị ngay (server trả kết quả chuẩn sau).
  const optimistic = (sources: UpdateCapital["sources"]): CapitalSummary | null =>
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

  async function put(sources: UpdateCapital["sources"], previous: CapitalSummary | null) {
    const guess = optimistic(sources);
    if (guess) onSummary(guess);
    try {
      const saved = await round3.saveCapital({ sources });
      onSummary(saved);
      ledgerChanged();
      return true;
    } catch (e) {
      if (previous) onSummary(previous);
      setFailure(
        e instanceof Error && e.message
          ? "Chưa lưu được: " + e.message
          : "Chưa lưu được. Anh/chị thử lại nhé.",
      );
      return false;
    }
  }

  async function save() {
    const { errors, sources } = parseDrafts(drafts);
    setErrors(errors);
    if (Object.keys(errors).length) return;
    setFailure("");
    const previous = summary;
    setBusy(true);
    const ok = await put(sources, previous);
    setBusy(false);
    if (ok) {
      setToast({ previous: previous?.sources ?? [] });
      onClose();
    }
  }

  async function undo() {
    if (!toast) return;
    setBusy(true);
    const ok = await put(toast.previous.map(toInput), summary);
    setBusy(false);
    if (ok) setToast(null);
  }

  const totals = optimistic(parseDrafts(drafts).sources);

  return (
    <>
      {open && (
      <div className="card cap-panel" id={id} role="region" aria-label="Chỉnh sửa nguồn vốn">
        <header className="cap-head">
          <div>
            <h3>Nguồn vốn của cửa hàng</h3>
            <p>
              Vốn tự có và các khoản vay. Modebt dùng số này để AI gợi ý thu – trả và cảnh báo
              đáo hạn; mọi tổng do máy tính.
            </p>
          </div>
          <button type="button" className="cap-close" onClick={onClose} aria-label="Đóng nguồn vốn">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        {!summary?.sources.length && (
          <p className="cap-empty">
            Chưa nhập nguồn vốn — thêm để AI tư vấn chính xác hơn.
          </p>
        )}

        {drafts.length > 0 && (
          <ol className="cap-rows">
            {drafts.map((d, i) => {
              const owner = d.kind === "owner";
              const base = `${uid}-${i}`;
              const err = errors[d.key];
              const rate = Number(d.rate.replace(",", "."));
              const interest =
                !owner && d.rate && Number.isFinite(rate)
                  ? sourceInterest({ amount: Number(d.amount.replace(/\D/g, "")), monthlyRate: rate })
                  : 0;
              return (
                <li key={d.key} className={"cap-row" + (err ? " invalid" : "")}>
                  <label className="cap-f kind">
                    <span>Loại</span>
                    <select
                      value={d.kind}
                      disabled={!canWrite}
                      onChange={(e) => update(d.key, { kind: e.target.value as CapitalKind })}
                    >
                      {KINDS.map((k) => (
                        <option key={k} value={k}>
                          {CAPITAL_KIND_LABEL[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="cap-f label">
                    <span>Tên</span>
                    <input
                      value={d.label}
                      maxLength={60}
                      disabled={!canWrite}
                      placeholder="VD: Vay Vietcombank"
                      aria-invalid={!!err}
                      aria-describedby={err ? base + "-err" : undefined}
                      onChange={(e) => update(d.key, { label: e.target.value })}
                    />
                  </label>
                  <label className="cap-f amount">
                    <span>Số tiền (đ)</span>
                    <input
                      inputMode="numeric"
                      value={d.amount}
                      disabled={!canWrite}
                      placeholder="0"
                      onChange={(e) => update(d.key, { amount: groupDigits(e.target.value) })}
                    />
                  </label>
                  <label className="cap-f rate">
                    <span>Lãi %/tháng</span>
                    <input
                      inputMode="decimal"
                      value={owner ? "" : d.rate}
                      disabled={!canWrite || owner}
                      placeholder={owner ? "—" : "VD: 1,2"}
                      onChange={(e) =>
                        update(d.key, { rate: e.target.value.replace(/[^\d.,]/g, "").slice(0, 5) })
                      }
                    />
                  </label>
                  <label className="cap-f due">
                    <span>Đáo hạn</span>
                    <input
                      type="date"
                      value={owner ? "" : d.dueDate}
                      disabled={!canWrite || owner}
                      onChange={(e) => update(d.key, { dueDate: e.target.value })}
                    />
                  </label>
                  {canWrite && (
                    <button
                      type="button"
                      className="cap-del"
                      aria-label={`Xoá dòng ${d.label || i + 1}`}
                      onClick={() => setDrafts((l) => l.filter((x) => x.key !== d.key))}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  )}
                  <p className="cap-row-foot">
                    {err ? (
                      <b id={base + "-err"} role="alert">
                        {err}
                      </b>
                    ) : interest ? (
                      <>Lãi ước tính {formatVnd(interest)}/tháng</>
                    ) : owner ? (
                      "Vốn của chủ tiệm, không tính lãi"
                    ) : (
                      "Không tính lãi"
                    )}
                    {!owner && d.dueDate && !err && <> · đáo hạn {ddmm(d.dueDate)}</>}
                  </p>
                </li>
              );
            })}
          </ol>
        )}

        {totals && drafts.length > 0 && (
          <dl className="cap-sum" aria-label="Tổng nguồn vốn">
            <div>
              <dt>Tổng vốn</dt>
              <dd>{formatVnd(totals.totalCapital)}</dd>
            </div>
            <div>
              <dt>Tiền vay</dt>
              <dd className="cap-loan">{formatVnd(totals.borrowed)}</dd>
            </div>
            <div>
              <dt>Lãi ước tính/tháng</dt>
              <dd>{formatVnd(totals.monthlyInterest)}</dd>
            </div>
            <div>
              <dt>Vốn lưu động</dt>
              <dd className={totals.workingCapital < 0 ? "cap-neg" : ""}>
                {totals.workingCapital < 0 ? "−" : ""}
                {formatVnd(Math.abs(totals.workingCapital))}
              </dd>
            </div>
          </dl>
        )}

        {failure && (
          <p className="cap-failure" role="alert">
            {failure}
          </p>
        )}

        {canWrite ? (
          <div className="cap-actions">
            <div className="cap-add">
              {(drafts.length ? ["bank_loan", "family", "owner"] : ["owner", "bank_loan"]).map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={drafts.length >= MAX}
                  onClick={() => setDrafts((l) => [...l, blank(k as CapitalKind)])}
                >
                  <Plus size={16} aria-hidden="true" /> {CAPITAL_KIND_LABEL[k as CapitalKind]}
                </button>
              ))}
            </div>
            <div className="cap-save">
              <button type="button" onClick={onClose}>
                Huỷ
              </button>
              <button type="button" className="primary" disabled={busy} onClick={() => void save()}>
                Lưu nguồn vốn
              </button>
            </div>
          </div>
        ) : (
          <p className="cap-readonly">Anh/chị đang có quyền xem. Chủ cửa hàng mới sửa được nguồn vốn.</p>
        )}
      </div>
      )}
      {toast && <CapitalToast busy={busy} onUndo={() => void undo()} onClose={() => setToast(null)} />}
    </>
  );
}

function CapitalToast({
  busy,
  onUndo,
  onClose,
}: {
  busy: boolean;
  onUndo: () => void;
  onClose: () => void;
}) {
  return (
    <aside className="toast" aria-label="Thông báo nguồn vốn">
      <div className="row">
        <p role="status">
          <CheckCircle2 size={20} aria-hidden="true" /> Đã lưu nguồn vốn
        </p>
        <button className="icon-button" aria-label="Đóng thông báo" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <button disabled={busy} onClick={onUndo}>
        <Undo2 size={18} aria-hidden="true" /> Hoàn tác
      </button>
    </aside>
  );
}
