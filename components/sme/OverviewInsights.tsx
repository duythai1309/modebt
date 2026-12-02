"use client";
import Link from "next/link";
import type { CustomerSummary, Reports } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import "./insights.css";

export function HoldersCard({
  customers,
  reports,
}: {
  customers: CustomerSummary[];
  reports: Reports;
}) {
  const total = Math.max(1, reports.totalOutstanding);
  const top = customers
    .filter((c) => c.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 5);
  const topShare = Math.round(
    (top.reduce((s, c) => s + c.balance, 0) / total) * 100,
  );
  const max = top[0]?.balance || 1;
  const aging = [
    ["a0", "0–7 ngày", reports.aging.d0_7],
    ["a1", "8–30 ngày", reports.aging.d8_30],
    ["a2", "Trên 30 ngày", reports.aging.d31plus],
  ] as const;
  return (
    <article className="card oi-holders">
      <header className="oi-head">
        <div>
          <h3>Tiền đang nằm ở khách</h3>
          <p>
            <b>{formatVnd(reports.totalOutstanding)}</b> · 5 khách đầu giữ{" "}
            <b>{topShare}%</b>
          </p>
        </div>
      </header>
      <div className="oi-aging" aria-label="Thời gian tiền nằm ở khách">
        <div className="oi-aging-bar" aria-hidden="true">
          {aging.map(([k, , v]) =>
            v > 0 ? <i key={k} className={k} style={{ flexGrow: v }} /> : null,
          )}
        </div>
        <ul>
          {aging.map(([k, label, v]) => (
            <li key={k}>
              <i className={"oi-sw " + k} aria-hidden="true" />
              {label}
              <b>{Math.round((v / total) * 100)}%</b>
            </li>
          ))}
        </ul>
      </div>
      <ol className="oi-top">
        {top.map((c) => (
          <li key={c.id}>
            <Link href={`/customers/${c.id}`}>
              <span className="oi-name">{c.name}</span>
              <b>{formatVnd(c.balance)}</b>
              <span className="oi-track" aria-hidden="true">
                <i
                  className={c.risk.level === "high" ? "high" : ""}
                  style={{ width: (c.balance / max) * 100 + "%" }}
                />
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="oi-foot">
        Thanh đỏ: khách rủi ro cao.{" "}
        <Link href="/customers">Xem tất cả khách →</Link>
      </p>
    </article>
  );
}
