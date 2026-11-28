import type { Statement } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { QrBlock } from "./QrBlock";
import { BankSetupHint } from "@/components/BankSetupHint";
export function StatementView({ statement: s }: { statement: Statement }) {
  const es = s.entries.filter(
    (e) => e.kind === "credit" || e.kind === "payment",
  );
  const total = es
      .filter((e) => e.kind === "credit")
      .reduce((n, e) => n + e.amount, 0),
    paid = es
      .filter((e) => e.kind === "payment")
      .reduce((n, e) => n + e.amount, 0);
  return (
    <>
      <header className="public-header">
        <h1>Sổ của {s.customerName}</h1>
        <p>Sổ do {s.shopName} ghi · Chỉ xem</p>
        <div>
          <span>Số tiền cần thanh toán</span>
          <strong
            className="big"
            style={{ display: "block" }}
            data-testid="statement-balance"
          >
            {formatVnd(Math.max(s.balance, 0))}
          </strong>
        </div>
      </header>
      <div className="public-content">
        {s.vietqr ? (
          <QrBlock qr={s.vietqr} />
        ) : s.balance > 0 ? (
          <BankSetupHint />
        ) : (
          <section className="card">
            <h2>Đã thanh toán đủ</h2>
            <p>Quý khách không còn khoản cần thanh toán.</p>
          </section>
        )}
        <section className="card">
          <h2>Các lần mua và thanh toán</h2>
          <p className="muted">
            Tổng mua chịu {formatVnd(total)} · Tổng đã thanh toán{" "}
            {formatVnd(paid)}
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Giao dịch</th>
                  <th style={{ textAlign: "right" }}>Số tiền</th>
                </tr>
              </thead>
              <tbody>
                {es.map((e, i) => (
                  <tr key={i}>
                    <td>
                      {new Date(e.occurredAt).toLocaleDateString("vi-VN")}
                    </td>
                    <td>
                      {e.kind === "credit" ? "Ghi sổ" : "Đã thanh toán"}
                      {e.note && <p className="muted">{e.note}</p>}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {e.kind === "credit" ? "+" : "−"}
                      {formatVnd(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!es.length && <p className="muted">Chưa có giao dịch.</p>}
        </section>
      </div>
    </>
  );
}
