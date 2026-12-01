"use client";
import Link from "next/link";
import { useState } from "react";
import type {
  CalendarResponse,
  CustomerSummary,
  Reports,
} from "@/lib/contracts";
import { shiftDay } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import "./insights.css";

const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000)
    return (a / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + "tr";
  if (a >= 1_000) return Math.round(a / 1e3) + "k";
  return a ? String(a) : "0";
};
const mondayOf = (iso: string) =>
  shiftDay(iso, -((new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7));

export type WeekCol = {
  key: string;
  label: string;
  sub: string;
  inflow: number;
  outflow: number;
};
/** Overdue + the next 8 calendar weeks (Mon–Sun) of promised inflow vs payable outflow. */
export function weekColumns(cal: CalendarResponse, today: string): WeekCol[] {
  const monday = mondayOf(today);
  const cols: WeekCol[] = [
    {
      key: "od",
      label: "Quá hạn",
      sub: "chưa xong",
      inflow: 0,
      outflow: 0,
    },
    ...Array.from({ length: 8 }, (_, i) => {
      const from = shiftDay(monday, i * 7);
      return {
        key: from,
        label: i === 0 ? "Tuần này" : i === 1 ? "Tuần sau" : ddmm(from),
        sub: `${ddmm(from)}–${ddmm(shiftDay(from, 6))}`,
        inflow: 0,
        outflow: 0,
      };
    }),
  ];
  for (const e of cal.overdue) {
    if (e.kind === "collect") cols[0].inflow += e.amount;
    else cols[0].outflow += e.amount;
  }
  for (const e of cal.events) {
    const i = Math.floor(
      (Date.parse(e.date + "T00:00:00Z") - Date.parse(monday + "T00:00:00Z")) /
        (7 * 86_400_000),
    );
    const col = cols[i + 1];
    if (!col) continue;
    if (e.kind === "collect") col.inflow += e.amount;
    else col.outflow += e.amount;
  }
  return cols;
}

export function OverviewInsights({
  upcoming,
  customers,
  reports,
  today,
}: {
  upcoming: CalendarResponse;
  customers: CustomerSummary[];
  reports: Reports;
  today: string;
}) {
  return (
    <section className="oi" aria-label="Nhìn nhanh số liệu">
      <WeeksCard upcoming={upcoming} today={today} />
      <HoldersCard customers={customers} reports={reports} />
    </section>
  );
}

export function WeeksCard({
  upcoming,
  today,
  bare = false,
}: {
  upcoming: CalendarResponse;
  today: string;
  bare?: boolean;
}) {
  const cols = weekColumns(upcoming, today);
  const [hover, setHover] = useState<number | null>(null);
  const maxIn = Math.max(0, ...cols.map((c) => c.inflow));
  const maxOut = Math.max(0, ...cols.map((c) => c.outflow));
  // Same đồng-per-pixel scale above and below the axis: halves sized by their largest bar.
  const total = Math.max(1, maxIn + maxOut);
  const upH = Math.max(24, Math.round((260 * maxIn) / total));
  const rows = `${upH}px 2px ${Math.max(24, 260 - upH)}px auto auto`;
  const future = cols.slice(1);
  const tIn = future.reduce((s, c) => s + c.inflow, 0);
  const tOut = future.reduce((s, c) => s + c.outflow, 0);
  const worst = future.reduce(
    (m, c) => (c.inflow - c.outflow < m.inflow - m.outflow ? c : m),
    future[0],
  );
  const h = hover === null ? null : cols[hover];
  return (
    <article className={bare ? "oi-weeks bare" : "card oi-weeks"}>
      <header className="oi-head">
        <div>
          <h3 hidden={bare}>8 tuần tới: thu theo hẹn và cần trả</h3>
          <p>
            Thu <b className="oi-in">{formatVnd(tIn)}</b> · Trả{" "}
            <b className="oi-out">{formatVnd(tOut)}</b>
            {worst && worst.inflow - worst.outflow < 0 && (
              <>
                {" "}
                · Tuần căng nhất: <b>{worst.label}</b> (
                <span className="oi-out">
                  −{formatVnd(worst.outflow - worst.inflow)}
                </span>
                )
              </>
            )}
          </p>
        </div>
        <span className="oi-legend" aria-hidden="true">
          <span>
            <i className="in" /> Khách hẹn trả
          </span>
          <span>
            <i className="out" /> Cần trả NCC
          </span>
        </span>
      </header>
      <div
        className="oi-chart"
        role="img"
        aria-label={`8 tuần tới: thu ${formatVnd(tIn)}, trả ${formatVnd(tOut)}`}
        onMouseLeave={() => setHover(null)}
      >
        <div className="oi-cols">
          {cols.map((c, i) => {
            const net = c.inflow - c.outflow;
            return (
              <div
                key={c.key}
                style={{ gridTemplateRows: rows }}
                className={
                  "oi-col" +
                  (c.key === "od" ? " od" : "") +
                  (hover === i ? " hover" : "")
                }
                onMouseEnter={() => setHover(i)}
              >
                <span className="oi-up">
                  {c.inflow > 0 && (
                    <>
                      <small>{compact(c.inflow)}</small>
                      <i
                        className="in"
                        style={{
                          height: (c.inflow / Math.max(1, maxIn)) * 100 + "%",
                        }}
                      />
                    </>
                  )}
                </span>
                <span className="oi-axis" />
                <span className="oi-down">
                  {c.outflow > 0 && (
                    <>
                      <i
                        className="out"
                        style={{
                          height: (c.outflow / Math.max(1, maxOut)) * 100 + "%",
                        }}
                      />
                      <small>{compact(c.outflow)}</small>
                    </>
                  )}
                </span>
                <span className="oi-label">{c.label}</span>
                <span
                  className={
                    "oi-net " + (net > 0 ? "pos" : net < 0 ? "neg" : "")
                  }
                >
                  {net === 0 ? "—" : (net > 0 ? "+" : "−") + compact(net)}
                </span>
              </div>
            );
          })}
        </div>
        {h && (
          <div
            className="oi-tip"
            style={{
              left: `clamp(80px, ${((hover! + 0.5) / cols.length) * 100}%, calc(100% - 80px))`,
            }}
          >
            <strong>
              {h.label} <small>{h.sub}</small>
            </strong>
            <span>
              <i className="in" /> Khách hẹn trả <b>{formatVnd(h.inflow)}</b>
            </span>
            <span>
              <i className="out" /> Cần trả <b>{formatVnd(h.outflow)}</b>
            </span>
            <span>
              Chênh lệch <b>{formatVnd(h.inflow - h.outflow)}</b>
            </span>
          </div>
        )}
      </div>
      <p className="oi-foot">
        Dòng dưới cột là chênh lệch thu − trả của từng tuần.{" "}
        <Link href="/reports#dong-tien">Xem dòng tiền chi tiết →</Link>
      </p>
    </article>
  );
}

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
