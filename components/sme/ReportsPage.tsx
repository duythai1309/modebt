"use client";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CalendarResponse,
  CashDrawer,
  CustomerSummary,
  Profit,
  Reports,
  Weekly,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { round3 } from "@/lib/client/round3";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { formatVnd } from "@/lib/core/format";
import { DayEventsPopover, dayEvents } from "./DayEvents";
import { MoneyInput } from "./FinanceVisuals";
import { FinancialOffers } from "./Round3";
import "./reports.css";

// ---------- helpers ----------
const TZ = "Asia/Ho_Chi_Minh";
const isoDay = (d: Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d);
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const weekday = (iso: string) =>
  ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][
    new Date(iso + "T00:00:00Z").getUTCDay()
  ];
const monthLabel = (m: string) => "T" + Number(m.slice(5, 7));
const prevMonths = (count: number) => {
  const now = isoDay(new Date()).slice(0, 7);
  let [y, m] = now.split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
};
/** 1.250.000 -> "1,3tr"; 450.000 -> "450k" */
export const compactVnd = (v: number) => {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1_000_000_000)
    return (
      sign + (a / 1e9).toFixed(1).replace(".", ",").replace(",0", "") + "tỷ"
    );
  if (a >= 1_000_000)
    return (
      sign + (a / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + "tr"
    );
  if (a >= 1_000) return sign + Math.round(a / 1e3) + "k";
  return sign + a;
};
const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;
/** Round an axis maximum up to a "nice" value. */
const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(640);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setWidth(Math.max(280, Math.round(e.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

// ---------- data ----------
type Range = 14 | 30 | 60;
type Data = {
  shopName: string;
  reports: Reports;
  customers: CustomerSummary[];
  suppliers: CustomerSummary[];
  cash: CashDrawer;
  profits: Profit[];
  weekly: Weekly | null;
  calendar: CalendarResponse;
  role: string;
  today: string;
};

export type FlowDay = {
  date: string;
  inflow: number;
  outflow: number;
  balance: number;
};
/** Daily promised inflow / payable outflow, plus projected cash. Overdue payables land on day 0. */
export function buildFlow(
  calendar: CalendarResponse,
  start: number,
  today: string,
  days: number,
): FlowDay[] {
  const byDay = new Map<string, { inflow: number; outflow: number }>();
  for (let i = 0; i < days; i++)
    byDay.set(addDays(today, i), { inflow: 0, outflow: 0 });
  for (const e of calendar.events) {
    const slot = byDay.get(e.date);
    if (!slot) continue;
    if (e.kind === "collect") slot.inflow += e.amount;
    else slot.outflow += e.amount;
  }
  const overduePay = calendar.overdue
    .filter((e) => e.kind === "pay")
    .reduce((s, e) => s + e.amount, 0);
  const first = byDay.get(today);
  if (first) first.outflow += overduePay;
  let balance = start;
  return [...byDay.entries()].map(([date, v]) => {
    balance += v.inflow - v.outflow;
    return { date, ...v, balance };
  });
}

function useReportData(range: Range) {
  return useLedgerLoad(
    useCallback(async (): Promise<Data> => {
      const today = isoDay(new Date());
      const months = prevMonths(6);
      const [shop, reports, customers, suppliers, cash, members, calendar] =
        await Promise.all([
          api.getShop(),
          api.getReports(),
          api.listCustomers({ sort: "balance" }),
          api.listCustomers({ role: "supplier", sort: "due" }),
          round3.cash(),
          round3.members().catch(() => ({ me: { role: "viewer" } })),
          api.getCalendar(today, addDays(today, range - 1)),
        ]);
      const [profits, weekly] = await Promise.all([
        Promise.all(months.map((m) => round3.profitMonth(m))),
        round3.weekly().catch(() => null),
      ]);
      return {
        shopName: shop.name,
        reports,
        customers,
        suppliers,
        cash,
        profits,
        weekly,
        calendar: calendar as CalendarResponse,
        role: (members as { me: { role: string } }).me.role,
        today,
      };
    }, [range]),
  );
}

// ---------- page ----------
const SECTIONS = [
  ["tong-quan", "Tổng quan"],
  ["dong-tien", "Dòng tiền"],
  ["loi-lo", "Lời lỗ"],
  ["phai-thu", "Phải thu"],
  ["phai-tra", "Phải trả"],
] as const;

export function ReportsPage() {
  const [range, setRange] = useState<Range>(30);
  const { data, error, refresh } = useReportData(range);
  const [active, setActive] = useState<string>("tong-quan");

  useEffect(() => {
    if (!data) return;
    const els = SECTIONS.map(([id]) => document.getElementById(id)).filter(
      Boolean,
    ) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-120px 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [data]);

  if (error)
    return (
      <div className="page-content">
        <p className="error" role="alert">
          {error}
        </p>
        <button onClick={() => void refresh()}>Thử lại</button>
      </div>
    );
  if (!data)
    return (
      <div className="page-content rp">
        <header className="page-intro">
          <h1>Báo cáo</h1>
        </header>
        <div className="rp-kpis" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="card rp-kpi rp-skeleton" />
          ))}
        </div>
        <div className="card rp-skeleton rp-skeleton-chart" />
      </div>
    );

  return (
    <div className="page-content rp">
      <header className="page-intro rp-intro">
        <span>
          {data.shopName} · Cập nhật{" "}
          {new Date().toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: TZ,
          })}{" "}
          {ddmm(data.today)}
        </span>
        <h1>Báo cáo</h1>
        <p>
          Tiền đang có, dòng tiền sắp tới, lời lỗ và các khoản thu – trả trong
          một trang.
        </p>
      </header>

      <nav className="rp-subnav" aria-label="Mục trong báo cáo">
        {SECTIONS.map(([id, label]) => (
          <a
            key={id}
            href={"#" + id}
            aria-current={active === id ? "true" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>

      <section id="tong-quan" className="rp-section" aria-label="Tổng quan">
        <Kpis data={data} />
      </section>

      <section id="dong-tien" className="rp-section">
        <SectionHead
          title="Dòng tiền sắp tới"
          sub="Khách hẹn trả và hạn trả nhà cung cấp, tính từ tiền đang có."
        >
          <Segmented
            label="Khoảng thời gian"
            value={range}
            options={[
              [14, "14 ngày"],
              [30, "30 ngày"],
              [60, "60 ngày"],
            ]}
            onChange={(v) => setRange(v as Range)}
          />
        </SectionHead>
        <CashflowPanel data={data} range={range} />
        <div className="rp-grid-2">
          <DrawerCard data={data} onSaved={() => void refresh()} />
          <FinancialOffers cash={data.cash} monthly={data.profits.at(-1)} />
        </div>
      </section>

      <section id="loi-lo" className="rp-section">
        <SectionHead
          title="Lời lỗ"
          sub="Ước tính theo số liệu tháng bạn nhập: doanh thu − giá vốn − chi phí."
        />
        <ProfitPanel data={data} onSaved={() => void refresh()} />
      </section>

      <section id="phai-thu" className="rp-section">
        <SectionHead
          title="Phải thu"
          sub="Tiền khách còn chưa thanh toán: để bao lâu và nằm ở ai."
        >
          <Link className="r3-text-link" href="/customers">
            Mở danh sách khách →
          </Link>
        </SectionHead>
        <ReceivablePanel data={data} />
      </section>

      <section id="phai-tra" className="rp-section">
        <SectionHead
          title="Phải trả"
          sub="Hạn trả nhà cung cấp theo tuần và ai đang chiếm nhiều nhất."
        >
          <Link className="r3-text-link" href="/suppliers">
            Mở danh sách nhà cung cấp →
          </Link>
        </SectionHead>
        <PayablePanel data={data} />
      </section>
    </div>
  );
}

function SectionHead({
  title,
  sub,
  children,
}: {
  title: string;
  sub: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="rp-section-head">
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {children && <div className="rp-section-tools">{children}</div>}
    </header>
  );
}

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="rp-seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

// ---------- KPIs ----------
function Delta({ now, before }: { now: number; before: number | null }) {
  if (before === null || before === 0) return null;
  const d = Math.round(((now - before) / Math.abs(before)) * 100);
  if (d === 0) return <span className="rp-delta flat">= tháng trước</span>;
  return (
    <span className={"rp-delta " + (d > 0 ? "up" : "down")}>
      {d > 0 ? "▲" : "▼"} {Math.abs(d)}% so với tháng trước
    </span>
  );
}

function Kpis({ data }: { data: Data }) {
  const r = data.reports;
  const p = data.profits.at(-1)!;
  const net = r.totalOutstanding - r.totalPayable;
  const margin = p.revenue ? pct(p.profit ?? 0, p.revenue) : null;
  const tiles = [
    {
      key: "cash",
      label: "Tiền đang có",
      value: formatVnd(data.cash.total),
      sub: data.cash.updatedAt
        ? `Tiền mặt ${compactVnd(data.cash.cash)} · Tài khoản ${compactVnd(data.cash.bank)}`
        : "Chưa nhập tiền đang có",
      warn: data.cash.shortfall
        ? `Thiếu ${formatVnd(data.cash.shortfall)} để trả hết nhà cung cấp`
        : null,
    },
    {
      key: "receivable",
      label: "Chưa thu",
      value: formatVnd(r.totalOutstanding),
      sub: `${data.customers.filter((c) => c.balance > 0).length} khách · ${pct(r.aging.d31plus, r.totalOutstanding)}% để trên 30 ngày`,
      warn: r.overdueCollect
        ? `Quá hạn hẹn ${formatVnd(r.overdueCollect)}`
        : null,
    },
    {
      key: "payable",
      label: "Cần trả",
      value: formatVnd(r.totalPayable),
      sub: `${formatVnd(r.dueWithin7Days)} đến hạn trong 7 ngày`,
      warn: r.overduePay ? `Quá hạn ${formatVnd(r.overduePay)}` : null,
    },
    {
      key: "net",
      label: "Chênh lệch thu – trả",
      value: (net < 0 ? "−" : "+") + formatVnd(Math.abs(net)),
      sub:
        net >= 0
          ? "Tiền khách còn giữ nhiều hơn số cần trả"
          : "Số cần trả nhiều hơn tiền khách còn giữ",
      warn: null,
    },
    {
      key: "profit",
      label: `Lời ${monthLabel(p.month).replace("T", "tháng ")}`,
      value: p.profit === null ? "Chưa nhập" : formatVnd(p.profit),
      sub:
        margin === null
          ? "Nhập doanh thu để tính biên lời"
          : `Biên lời ${margin}% doanh thu`,
      delta:
        p.profit === null ? null : (
          <Delta now={p.profit} before={p.previousProfit} />
        ),
      warn: null,
    },
  ];
  return (
    <div className="rp-kpis">
      {tiles.map((t) => (
        <article key={t.key} className={"card rp-kpi rp-kpi-" + t.key}>
          <span className="rp-kpi-label">{t.label}</span>
          <strong className="rp-kpi-value" data-testid={"kpi-" + t.key}>
            {t.value}
          </strong>
          {"delta" in t && t.delta}
          <span className="rp-kpi-sub">{t.sub}</span>
          {t.warn && <span className="rp-kpi-warn">! {t.warn}</span>}
        </article>
      ))}
    </div>
  );
}

// ---------- Cash flow ----------
function CashflowPanel({ data, range }: { data: Data; range: Range }) {
  const flow = useMemo(
    () => buildFlow(data.calendar, data.cash.total, data.today, range),
    [data, range],
  );
  const totalIn = flow.reduce((s, d) => s + d.inflow, 0);
  const totalOut = flow.reduce((s, d) => s + d.outflow, 0);
  const low = flow.reduce((m, d) => (d.balance < m.balance ? d : m), flow[0]);
  const firstNegative = flow.find((d) => d.balance < 0);
  const [table, setTable] = useState(false);
  const [picked, setPicked] = useState<{
    date: string;
    anchor: HTMLElement;
    focusBack?: HTMLElement;
  } | null>(null);
  const pick = (date: string, anchor: HTMLElement, focusBack?: HTMLElement) =>
    setPicked({ date, anchor, focusBack });
  return (
    <div className="card rp-cashflow">
      <div className="rp-flow-summary">
        <div>
          <span>Khách hẹn trả</span>
          <strong className="rp-pos">+{formatVnd(totalIn)}</strong>
        </div>
        <div>
          <span>Phải trả nhà cung cấp</span>
          <strong className="rp-neg">−{formatVnd(totalOut)}</strong>
        </div>
        <div>
          <span>Tiền dự kiến cuối kỳ</span>
          <strong>{formatVnd(flow.at(-1)!.balance)}</strong>
        </div>
        <div>
          <span>Thấp nhất</span>
          <strong className={low.balance < 0 ? "rp-neg" : ""}>
            {formatVnd(low.balance)}
          </strong>
          <small>
            {weekday(low.date)} {ddmm(low.date)}
          </small>
        </div>
      </div>
      {firstNegative && (
        <p className="rp-alert" role="status">
          ! Nếu khách trả đúng hẹn, tiền vẫn hụt từ{" "}
          {weekday(firstNegative.date)} {ddmm(firstNegative.date)} (
          {formatVnd(firstNegative.balance)}). Cân nhắc dời bớt hạn trả hoặc thu
          tiền khách sớm.
        </p>
      )}
      <div className="rp-chart-head">
        <h3>Thu – trả theo ngày</h3>
        <div className="rp-legend" aria-hidden="true">
          <span>
            <i className="rp-pos" /> Khách hẹn trả
          </span>
          <span>
            <i className="rp-neg" /> Cần trả
          </span>
          <span>
            <i className="rp-ln" /> Tiền dự kiến
          </span>
        </div>
      </div>
      <FlowChart flow={flow} onPick={pick} />
      {flow.some((d) => d.inflow || d.outflow) && (
        <div className="rp-day-chips" aria-label="Ngày có thu – trả">
          {flow
            .filter((d) => d.inflow || d.outflow)
            .map((d) => (
              <button
                key={d.date}
                type="button"
                className="rp-day-chip"
                aria-haspopup="dialog"
                data-testid={"day-chip-" + d.date}
                onClick={(e) => pick(d.date, e.currentTarget)}
              >
                <b>
                  {d.date === data.today
                    ? "Hôm nay"
                    : weekday(d.date) + " " + ddmm(d.date)}
                </b>
                {d.inflow > 0 && (
                  <span className="rp-pos">+{compactVnd(d.inflow)}</span>
                )}
                {d.outflow > 0 && (
                  <span className="rp-neg">−{compactVnd(d.outflow)}</span>
                )}
              </button>
            ))}
        </div>
      )}
      <button
        type="button"
        className="rp-table-toggle"
        aria-expanded={table}
        onClick={() => setTable(!table)}
      >
        {table ? "Ẩn bảng số liệu" : "Xem bảng số liệu"}
      </button>
      {table && (
        <div className="rp-table-wrap">
          <table className="rp-table">
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Khách hẹn trả</th>
                <th>Cần trả</th>
                <th>Tiền dự kiến</th>
              </tr>
            </thead>
            <tbody>
              {flow
                .filter((d) => d.inflow || d.outflow)
                .map((d) => (
                  <tr key={d.date}>
                    <td>
                      <button
                        type="button"
                        className="rp-day-link"
                        aria-haspopup="dialog"
                        onClick={(e) => pick(d.date, e.currentTarget)}
                      >
                        {weekday(d.date)} {ddmm(d.date)}
                      </button>
                    </td>
                    <td>{d.inflow ? formatVnd(d.inflow) : "—"}</td>
                    <td>{d.outflow ? formatVnd(d.outflow) : "—"}</td>
                    <td>{formatVnd(d.balance)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
      {picked && (
        <DayEventsPopover
          title={
            (picked.date === data.today ? "Hôm nay, " : "") +
            weekday(picked.date) +
            " " +
            ddmm(picked.date)
          }
          events={dayEvents(data.calendar, picked.date, data.today)}
          anchor={picked.anchor}
          focusBack={picked.focusBack}
          onClose={() => setPicked(null)}
        />
      )}
      <p className="rp-footnote">
        Bấm vào một ngày có thu/trả để xem chi tiết. Khoản trả quá hạn được tính
        vào hôm nay. Khoản khách hẹn đã quá hạn không được tính vào dự kiến.
      </p>
    </div>
  );
}

function FlowChart({
  flow,
  onPick,
}: {
  flow: FlowDay[];
  onPick: (date: string, anchor: HTMLElement, focusBack?: HTMLElement) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 52;
  const padR = 12;
  const barsH = 150;
  const lineH = 110;
  const gap = 28;
  const axisH = 22;
  const H = barsH + gap + lineH + axisH;
  const innerW = width - padL - padR;
  const step = innerW / flow.length;
  const barW = Math.max(2, Math.min(18, step * 0.62));
  const flowMax = niceMax(
    Math.max(1, ...flow.map((d) => Math.max(d.inflow, d.outflow))),
  );
  const mid = barsH / 2;
  const yBar = (v: number) => (v / flowMax) * (mid - 6);
  const bMin = Math.min(0, ...flow.map((d) => d.balance));
  const bMaxRaw = Math.max(...flow.map((d) => d.balance), 1);
  const bMax = niceMax(bMaxRaw);
  const bLo = bMin < 0 ? -niceMax(-bMin) : 0;
  const lineTop = barsH + gap;
  const yLine = (v: number) =>
    lineTop + lineH - ((v - bLo) / (bMax - bLo)) * lineH;
  const x = (i: number) => padL + step * i + step / 2;
  const path = flow
    .map(
      (d, i) =>
        `${i ? "L" : "M"}${x(i).toFixed(1)},${yLine(d.balance).toFixed(1)}`,
    )
    .join("");
  const area =
    path +
    `L${x(flow.length - 1).toFixed(1)},${yLine(Math.max(bLo, 0)).toFixed(1)}L${x(0).toFixed(1)},${yLine(Math.max(bLo, 0)).toFixed(1)}Z`;
  const labelEvery = Math.max(1, Math.ceil(52 / step));
  const h = hover === null ? null : flow[hover];
  // Vùng bấm cho ngày có thu/trả: cao cả biểu đồ, rộng ≥ 44px nếu không lấn
  // sang ngày có sự kiện bên cạnh (chia đôi khoảng giữa hai ngày).
  const eventDays = flow
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => d.inflow > 0 || d.outflow > 0);
  const half = Math.max(22, step / 2);
  const hits = eventDays.map(({ d, i }, k) => {
    const c = x(i);
    const prev = eventDays[k - 1];
    const next = eventDays[k + 1];
    const left = Math.max(c - half, prev ? (x(prev.i) + c) / 2 : 0);
    const right = Math.min(c + half, next ? (x(next.i) + c) / 2 : width);
    return { d, i, left, w: right - left };
  });
  return (
    <div
      className="rp-chart"
      ref={ref}
      onMouseLeave={() => setHover(null)}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const i = Math.floor((e.clientX - r.left - padL) / step);
        setHover(i >= 0 && i < flow.length ? i : null);
      }}
    >
      <svg
        width={width}
        height={H}
        role="img"
        aria-label="Biểu đồ thu trả theo ngày và tiền dự kiến"
      >
        {/* bar grid */}
        {[flowMax, flowMax / 2, 0, -flowMax / 2, -flowMax].map((v) => (
          <g key={"g" + v}>
            <line
              x1={padL}
              x2={width - padR}
              y1={mid - yBar(v)}
              y2={mid - yBar(v)}
              className={v === 0 ? "rp-axis" : "rp-grid"}
            />
            {v !== 0 && Math.abs(v) === flowMax && (
              <text
                x={padL - 8}
                y={mid - yBar(v) + 4}
                className="rp-tick"
                textAnchor="end"
              >
                {(v > 0 ? "+" : "") + compactVnd(v)}
              </text>
            )}
          </g>
        ))}
        <text x={padL - 8} y={mid + 4} className="rp-tick" textAnchor="end">
          0
        </text>
        {hover !== null && (
          <rect
            x={padL + step * hover}
            width={step}
            y={0}
            height={H - axisH}
            className="rp-hover-band"
          />
        )}
        {flow.map((d, i) => (
          <g key={d.date}>
            {d.inflow > 0 && (
              <rect
                className="rp-bar-in"
                x={x(i) - barW / 2}
                width={barW}
                y={mid - yBar(d.inflow) - 1}
                height={yBar(d.inflow)}
                rx={Math.min(3, barW / 2)}
              />
            )}
            {d.outflow > 0 && (
              <rect
                className="rp-bar-out"
                x={x(i) - barW / 2}
                width={barW}
                y={mid + 1}
                height={yBar(d.outflow)}
                rx={Math.min(3, barW / 2)}
              />
            )}
          </g>
        ))}
        {/* projected balance */}
        {[bMax, bLo].map((v) => (
          <g key={"b" + v}>
            <line
              x1={padL}
              x2={width - padR}
              y1={yLine(v)}
              y2={yLine(v)}
              className="rp-grid"
            />
            <text
              x={padL - 8}
              y={yLine(v) + 4}
              className="rp-tick"
              textAnchor="end"
            >
              {compactVnd(v)}
            </text>
          </g>
        ))}
        {bLo < 0 && (
          <>
            <line
              x1={padL}
              x2={width - padR}
              y1={yLine(0)}
              y2={yLine(0)}
              className="rp-zero"
            />
            <text
              x={padL - 8}
              y={yLine(0) + 4}
              className="rp-tick"
              textAnchor="end"
            >
              0
            </text>
          </>
        )}
        <path d={area} className="rp-area" />
        <path d={path} className="rp-line" />
        {h && (
          <circle
            cx={x(hover!)}
            cy={yLine(h.balance)}
            r={5}
            className="rp-dot"
          />
        )}
        {flow.map((d, i) =>
          i % labelEvery === 0 ? (
            <text
              key={"x" + d.date}
              x={x(i)}
              y={H - 4}
              className="rp-tick"
              textAnchor="middle"
            >
              {i === 0 ? "Hôm nay" : ddmm(d.date)}
            </text>
          ) : null,
        )}
      </svg>
      {width > 0 &&
        hits.map(({ d, left, w }) => (
          // Lối tắt cho chuột: bấm cột ngày trên biểu đồ. Bàn phím / trình đọc
          // màn hình dùng các chip ngày (≥ 44px) ngay dưới biểu đồ.
          <span
            key={"hit" + d.date}
            aria-hidden="true"
            className="rp-day-hit"
            data-testid={"flow-day-" + d.date}
            style={{ left, width: w, height: H - axisH }}
            onClick={(e) => {
              const chip = e.currentTarget
                .closest(".rp-cashflow")
                ?.querySelector<HTMLElement>(
                  `[data-testid="day-chip-${d.date}"]`,
                );
              onPick(d.date, e.currentTarget, chip ?? undefined);
            }}
          />
        ))}
      {h && (
        <div
          className="rp-tooltip"
          style={{
            left: Math.min(Math.max(x(hover!), 90), width - 90),
          }}
        >
          <strong>
            {weekday(h.date)} {ddmm(h.date)}
          </strong>
          <span>
            <i className="rp-pos" /> Khách hẹn trả <b>{formatVnd(h.inflow)}</b>
          </span>
          <span>
            <i className="rp-neg" /> Cần trả <b>{formatVnd(h.outflow)}</b>
          </span>
          <span>
            <i className="rp-ln" /> Tiền dự kiến <b>{formatVnd(h.balance)}</b>
          </span>
        </div>
      )}
    </div>
  );
}

function DrawerCard({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const c = data.cash;
  const parts = [
    ["reserve", "Dành trả nhà cung cấp", c.reserveForSuppliers],
    ["capital", "Vốn quay vòng", c.capital],
    ["profit", "Lời ước tính", c.profitEstimate],
  ] as const;
  const [error, setError] = useState("");
  return (
    <section className="card rp-drawer">
      <h3>Ngăn kéo ảo</h3>
      <p className="rp-muted">{c.sentence}</p>
      <div className="rp-stack" aria-hidden="true">
        {parts.map(([k, , v]) =>
          v > 0 ? (
            <span
              key={k}
              className={k}
              style={{ flexGrow: v }}
              title={formatVnd(v)}
            />
          ) : null,
        )}
      </div>
      <dl className="rp-rows">
        {parts.map(([k, label, v]) => (
          <div key={k}>
            <dt>
              <i className={"rp-swatch " + k} />
              {label}
            </dt>
            <dd>
              {formatVnd(v)} <small>{pct(v, c.total)}%</small>
            </dd>
          </div>
        ))}
      </dl>
      {data.role !== "viewer" && (
        <details className="rp-edit">
          <summary>Cập nhật tiền đang có</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await round3.saveCash({
                  cash: Number(f.get("cash")),
                  bank: Number(f.get("bank")),
                });
                setError("");
                onSaved();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            <label>
              Tiền mặt
              <MoneyInput name="cash" initialValue={c.cash} />
            </label>
            <label>
              Tài khoản nhận tiền
              <MoneyInput name="bank" initialValue={c.bank} />
            </label>
            <button className="primary">Lưu tiền đang có</button>
            {error && <p role="alert">{error}</p>}
          </form>
        </details>
      )}
    </section>
  );
}

// ---------- Profit ----------
function ProfitPanel({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const p = data.profits.at(-1)!;
  const known = data.profits.filter((m) => m.profit !== null);
  const avg = known.length
    ? Math.round(known.reduce((s, m) => s + (m.profit ?? 0), 0) / known.length)
    : null;
  const [error, setError] = useState("");
  return (
    <div className="rp-grid-2 rp-grid-wide-left">
      <div className="card">
        <div className="rp-chart-head">
          <h3>Lời 6 tháng gần nhất</h3>
          {avg !== null && (
            <span className="rp-muted">Trung bình {formatVnd(avg)}/tháng</span>
          )}
        </div>
        <ProfitChart months={data.profits} />
      </div>
      <div className="card rp-waterfall">
        <h3>
          Tháng {Number(p.month.slice(5, 7))}/{p.month.slice(0, 4)}
        </h3>
        <p className="rp-muted">{p.sentence}</p>
        {p.revenue !== null ? (
          <Waterfall p={p} />
        ) : (
          <p className="rp-empty">Chưa có số liệu tháng này.</p>
        )}
        {data.role !== "viewer" && (
          <details className="rp-edit" open={p.revenue === null}>
            <summary>Nhập số liệu tháng</summary>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  await round3.saveProfit({
                    month: p.month,
                    revenue: Number(f.get("revenue")),
                    cogs: Number(f.get("cogs")),
                    expenses: Number(f.get("expenses")),
                  });
                  setError("");
                  onSaved();
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            >
              {(["revenue", "cogs", "expenses"] as const).map((key, i) => (
                <label key={key}>
                  {["Doanh thu", "Giá vốn", "Chi phí"][i]}
                  <MoneyInput name={key} initialValue={p[key] ?? 0} />
                </label>
              ))}
              <button className="primary">Lưu số liệu tháng</button>
              {error && <p role="alert">{error}</p>}
            </form>
          </details>
        )}
      </div>
    </div>
  );
}

function ProfitChart({ months }: { months: Profit[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 220;
  const padL = 52;
  const padB = 26;
  const padT = 22;
  const vals = months.map((m) => m.profit ?? 0);
  const max = niceMax(Math.max(1, ...vals));
  const min = Math.min(0, ...vals) < 0 ? -niceMax(-Math.min(...vals)) : 0;
  const plotH = H - padB - padT;
  const y = (v: number) => padT + ((max - v) / (max - min)) * plotH;
  const step = (width - padL - 8) / months.length;
  const barW = Math.min(44, step * 0.56);
  const h = hover === null ? null : months[hover];
  return (
    <div className="rp-chart" ref={ref}>
      <svg
        width={width}
        height={H}
        role="img"
        aria-label="Biểu đồ lời theo tháng"
        onMouseLeave={() => setHover(null)}
      >
        {[max, max / 2, 0, ...(min < 0 ? [min] : [])].map((v) => (
          <g key={v}>
            <line
              x1={padL}
              x2={width - 8}
              y1={y(v)}
              y2={y(v)}
              className={v === 0 ? "rp-axis" : "rp-grid"}
            />
            <text
              x={padL - 8}
              y={y(v) + 4}
              className="rp-tick"
              textAnchor="end"
            >
              {compactVnd(v)}
            </text>
          </g>
        ))}
        {months.map((m, i) => {
          const cx = padL + step * i + step / 2;
          const v = m.profit;
          const last = i === months.length - 1;
          return (
            <g
              key={m.month}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              tabIndex={0}
              aria-label={`${monthLabel(m.month)}: ${v === null ? "chưa nhập" : formatVnd(v)}`}
            >
              <rect
                x={padL + step * i}
                width={step}
                y={0}
                height={H - padB}
                className={hover === i ? "rp-hover-band" : "rp-hit"}
              />
              {v === null ? (
                <rect
                  x={cx - barW / 2}
                  width={barW}
                  y={y(0) - 4}
                  height={4}
                  rx={2}
                  className="rp-bar-empty"
                />
              ) : (
                <rect
                  x={cx - barW / 2}
                  width={barW}
                  y={v >= 0 ? y(v) : y(0)}
                  height={Math.max(2, Math.abs(y(v) - y(0)))}
                  rx={4}
                  className={
                    v < 0
                      ? "rp-bar-loss"
                      : last
                        ? "rp-bar-profit"
                        : "rp-bar-profit muted"
                  }
                />
              )}
              {(last || hover === i) && v !== null && (
                <text
                  x={cx}
                  y={(v >= 0 ? y(v) : y(0)) - 6}
                  textAnchor="middle"
                  className="rp-value-label"
                >
                  {compactVnd(v)}
                </text>
              )}
              <text
                x={cx}
                y={H - 6}
                textAnchor="middle"
                className={"rp-tick" + (last ? " strong" : "")}
              >
                {monthLabel(m.month)}
              </text>
            </g>
          );
        })}
      </svg>
      {h && (
        <div
          className="rp-tooltip"
          style={{
            left: Math.min(
              Math.max(padL + step * hover! + step / 2, 90),
              width - 90,
            ),
          }}
        >
          <strong>
            Tháng {Number(h.month.slice(5, 7))}/{h.month.slice(0, 4)}
          </strong>
          {h.revenue === null ? (
            <span>Chưa nhập số liệu</span>
          ) : (
            <>
              <span>
                Doanh thu <b>{formatVnd(h.revenue)}</b>
              </span>
              <span>
                Giá vốn <b>{formatVnd(h.cogs ?? 0)}</b>
              </span>
              <span>
                Chi phí <b>{formatVnd(h.expenses ?? 0)}</b>
              </span>
              <span>
                Lời <b>{formatVnd(h.profit ?? 0)}</b> (
                {pct(h.profit ?? 0, h.revenue)}%)
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Waterfall({ p }: { p: Profit }) {
  const rev = p.revenue ?? 0;
  const steps = [
    { label: "Doanh thu", value: rev, from: 0, to: rev, kind: "total" },
    {
      label: "Giá vốn",
      value: -(p.cogs ?? 0),
      from: rev - (p.cogs ?? 0),
      to: rev,
      kind: "minus",
    },
    {
      label: "Chi phí",
      value: -(p.expenses ?? 0),
      from: rev - (p.cogs ?? 0) - (p.expenses ?? 0),
      to: rev - (p.cogs ?? 0),
      kind: "minus",
    },
    {
      label: "Lời",
      value: p.profit ?? 0,
      from: Math.min(0, p.profit ?? 0),
      to: Math.max(0, p.profit ?? 0),
      kind: (p.profit ?? 0) < 0 ? "loss" : "result",
    },
  ];
  const scale = Math.max(rev, 1);
  return (
    <ul className="rp-wf" aria-label="Từ doanh thu đến tiền lời">
      {steps.map((s) => (
        <li key={s.label}>
          <span className="rp-wf-label">{s.label}</span>
          <span className="rp-wf-track">
            <span
              className={"rp-wf-bar " + s.kind}
              style={{
                left: (Math.max(0, s.from) / scale) * 100 + "%",
                width: Math.max(0.8, ((s.to - s.from) / scale) * 100) + "%",
              }}
            />
          </span>
          <span className="rp-wf-value">
            {s.value < 0 ? "−" : ""}
            {formatVnd(Math.abs(s.value))}
            {s.kind !== "total" && (
              <small>{pct(Math.abs(s.value), rev)}%</small>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ---------- Receivables ----------
function ReceivablePanel({ data }: { data: Data }) {
  const r = data.reports;
  const buckets = [
    ["a0", "0–7 ngày", r.aging.d0_7],
    ["a1", "8–30 ngày", r.aging.d8_30],
    ["a2", "Trên 30 ngày", r.aging.d31plus],
  ] as const;
  const owing = data.customers.filter((c) => c.balance > 0);
  const top = [...owing].sort((a, b) => b.balance - a.balance).slice(0, 6);
  const top5Share = pct(
    top.slice(0, 5).reduce((s, c) => s + c.balance, 0),
    r.totalOutstanding,
  );
  const risk = { low: 0, medium: 0, high: 0 } as Record<string, number>;
  owing.forEach((c) => (risk[c.risk.level] += c.balance));
  return (
    <div className="rp-grid-2">
      <div className="card">
        <div className="rp-chart-head">
          <h3>Tuổi khoản chưa thu</h3>
          <span className="rp-muted">Tính từ lần mua chịu cũ nhất</span>
        </div>
        <div className="rp-stack rp-stack-lg" aria-hidden="true">
          {buckets.map(([k, , v]) =>
            v > 0 ? (
              <span key={k} className={k} style={{ flexGrow: v }} />
            ) : null,
          )}
        </div>
        <dl className="rp-rows">
          {buckets.map(([k, label, v]) => (
            <div key={k}>
              <dt>
                <i className={"rp-swatch " + k} />
                {label}
              </dt>
              <dd>
                {formatVnd(v)} <small>{pct(v, r.totalOutstanding)}%</small>
              </dd>
            </div>
          ))}
        </dl>
        <h4 className="rp-subhead">Theo mức rủi ro</h4>
        <div className="rp-risk">
          {(
            [
              ["high", "Cao"],
              ["medium", "Vừa"],
              ["low", "Thấp"],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className={"rp-risk-" + k}>
              <span>
                <b aria-hidden="true">
                  {k === "high" ? "!" : k === "medium" ? "•" : "✓"}
                </b>{" "}
                Rủi ro {label.toLowerCase()}
              </span>
              <strong>{formatVnd(risk[k])}</strong>
              <small>
                {owing.filter((c) => c.risk.level === k).length} khách
              </small>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="rp-chart-head">
          <h3>Khách giữ nhiều tiền nhất</h3>
          <span className="rp-muted">
            5 khách đầu chiếm {top5Share}% chưa thu
          </span>
        </div>
        <RankBars
          rows={top.map((c) => ({
            id: c.id,
            href: "/customers/" + c.id,
            name: c.name,
            value: c.balance,
            note:
              c.risk.level === "high"
                ? "Rủi ro cao"
                : c.oldestUnpaidAt
                  ? `Từ ${ddmm(c.oldestUnpaidAt.slice(0, 10))}`
                  : "",
            tone: c.risk.level === "high" ? "warn" : "",
          }))}
          total={r.totalOutstanding}
          kind="in"
        />
        {data.weekly && (
          <>
            <h4 className="rp-subhead">
              Tuần này ({ddmm(data.weekly.weekStart)} –{" "}
              {ddmm(data.weekly.weekEnd)})
            </h4>
            <div className="rp-mini-stats">
              <div>
                <span>Đã thu</span>
                <strong className="rp-pos">
                  {formatVnd(data.weekly.collected)}
                </strong>
              </div>
              <div>
                <span>Bán chịu mới</span>
                <strong>{formatVnd(data.weekly.newCredit)}</strong>
              </div>
              <div>
                <span>Đã trả NCC</span>
                <strong className="rp-neg">
                  {formatVnd(data.weekly.paidSuppliers)}
                </strong>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function RankBars({
  rows,
  total,
  kind,
}: {
  rows: {
    id: string;
    href: string;
    name: string;
    value: number;
    note: string;
    tone: string;
  }[];
  total: number;
  kind: "in" | "out";
}) {
  if (!rows.length) return <p className="rp-empty">Chưa có khoản nào.</p>;
  const max = rows[0].value || 1;
  return (
    <ol className="rp-rank">
      {rows.map((row) => (
        <li key={row.id}>
          <Link href={row.href}>
            <span className="rp-rank-name">{row.name}</span>
            <span className="rp-rank-value">
              {formatVnd(row.value)} <small>{pct(row.value, total)}%</small>
            </span>
            <span className="rp-rank-track" aria-hidden="true">
              <span
                className={"rp-rank-bar " + kind}
                style={{ width: (row.value / max) * 100 + "%" }}
              />
            </span>
            {row.note && (
              <span className={"rp-rank-note " + row.tone}>{row.note}</span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  );
}

// ---------- Payables ----------
function PayablePanel({ data }: { data: Data }) {
  const r = data.reports;
  const today = data.today;
  // Monday of the current week (VN)
  const dow = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
  const monday = addDays(today, -dow);
  const weeks = Array.from({ length: 6 }, (_, i) => ({
    start: addDays(monday, i * 7),
    end: addDays(monday, i * 7 + 6),
    amount: 0,
    count: 0,
  }));
  let overdue = 0;
  for (const d of r.payableSchedule) {
    if (d.dueDate < today) {
      overdue += d.amount;
      continue;
    }
    const w = weeks.find((w) => d.dueDate >= w.start && d.dueDate <= w.end);
    if (w) {
      w.amount += d.amount;
      w.count += 1;
    }
  }
  const later =
    r.totalPayable - overdue - weeks.reduce((s, w) => s + w.amount, 0);
  const cols = [
    { key: "od", label: "Quá hạn", sub: "", amount: overdue, cls: "od" },
    ...weeks.map((w, i) => ({
      key: w.start,
      label: i === 0 ? "Tuần này" : i === 1 ? "Tuần sau" : ddmm(w.start),
      sub: `${ddmm(w.start)}–${ddmm(w.end)}`,
      amount: w.amount,
      cls: i === 0 ? "now" : "",
    })),
    {
      key: "later",
      label: "Sau đó",
      sub: "hoặc chưa hẹn",
      amount: Math.max(0, later),
      cls: "later",
    },
  ];
  const max = Math.max(1, ...cols.map((c) => c.amount));
  const top = [...data.suppliers]
    .filter((s) => s.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 6);
  return (
    <div className="rp-grid-2 rp-grid-wide-left">
      <div className="card">
        <div className="rp-chart-head">
          <h3>Hạn trả theo tuần</h3>
          <span className="rp-muted">Tổng {formatVnd(r.totalPayable)}</span>
        </div>
        <div className="rp-weeks" role="list">
          {cols.map((c) => (
            <div
              key={c.key}
              role="listitem"
              className={"rp-week " + c.cls}
              aria-label={`${c.label}: ${formatVnd(c.amount)}`}
            >
              <span className="rp-week-value">
                {c.amount ? compactVnd(c.amount) : "—"}
              </span>
              <span className="rp-week-track">
                <span
                  className="rp-week-bar"
                  style={{ height: (c.amount / max) * 100 + "%" }}
                />
              </span>
              <span className="rp-week-label">{c.label}</span>
              <small>{c.sub}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="rp-chart-head">
          <h3>Nhà cung cấp cần trả nhiều nhất</h3>
        </div>
        <RankBars
          rows={top.map((s) => ({
            id: s.id,
            href: "/suppliers/" + s.id,
            name: s.name,
            value: s.balance,
            note: s.nextDue
              ? s.nextDue.dueDate < today
                ? `Quá hạn từ ${ddmm(s.nextDue.dueDate)}`
                : `Hạn gần nhất ${ddmm(s.nextDue.dueDate)}`
              : "Chưa có hạn",
            tone: s.nextDue && s.nextDue.dueDate < today ? "warn" : "",
          }))}
          total={r.totalPayable}
          kind="out"
        />
      </div>
    </div>
  );
}
