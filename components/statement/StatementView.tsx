import type { Statement } from "@/lib/contracts";
import { formatDay, formatVnd } from "@/lib/core/format";
import { BankSetupHint } from "@/components/BankSetupHint";
import { QrBlock } from "./QrBlock";
export function StatementView({ statement: s }: { statement: Statement }) {
  return (
    <>
      <section className="hero statement-hero">
        <p className="hero-kicker">{s.shopName}</p>
        <h1>Sổ của {s.customerName}</h1>
        <p className="hero-meta">Cùng xem sổ, rõ từng khoản.</p>
      </section>
      {s.vietqr ? (
        <QrBlock qr={s.vietqr} amount={s.balance} />
      ) : s.balance > 0 ? (
        <BankSetupHint />
      ) : null}
      <section className="card total statement-balance">
        <p>
          {s.balance > 0
            ? "Số tiền còn nợ"
            : s.balance === 0
              ? "Đã trả hết"
              : "Số tiền trả dư"}
        </p>
        <div className="big debt">{formatVnd(Math.abs(s.balance))}</div>
      </section>
      <section className="card">
        <h2>Chi tiết sổ</h2>
        <div className="statement-totals">
          <div>
            <span>Tổng nợ</span>
            <strong className="debt">
              {formatVnd(
                s.entries
                  .filter((e) => e.kind === "credit")
                  .reduce((sum, e) => sum + e.amount, 0),
              )}
            </strong>
          </div>
          <div>
            <span>Tổng đã trả</span>
            <strong className="positive">
              {formatVnd(
                s.entries
                  .filter((e) => e.kind === "payment")
                  .reduce((sum, e) => sum + e.amount, 0),
              )}
            </strong>
          </div>
        </div>
        {s.entries.length === 0 && <p>Chưa có khoản ghi nào.</p>}
        {s.entries.map((e, i) => (
          <div className="customer-row" key={i}>
            <div>
              <strong>{e.kind === "credit" ? "Nợ" : "Trả"}</strong> ·{" "}
              {formatDay(e.occurredAt)}
              {e.items.map((it, j) => (
                <div className="muted" key={j}>
                  {it.qty} × {it.name}
                </div>
              ))}
              {e.note && <div className="muted">{e.note}</div>}
            </div>
            <strong className={e.kind === "credit" ? "debt" : "positive"}>
              {formatVnd(e.amount)}
            </strong>
          </div>
        ))}
      </section>
      <p className="muted">
        Sổ do {s.shopName} ghi. Nếu có sai sót, hãy báo trực tiếp cho tiệm.
      </p>
    </>
  );
}
