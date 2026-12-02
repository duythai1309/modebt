"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CalendarEvent,
  CalendarResponse,
  CapitalSummary,
  CashDrawer,
  CustomerSummary,
  Reports,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { round3 } from "@/lib/client/round3";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { calendarToday, shiftDay } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import { initials } from "@/lib/client/display";
import { WelcomeScreen } from "./WelcomeScreen";
import { DueActions } from "./DueLists";
import { Incoming } from "./Round3";
import { TodoPanel } from "./TodoPanel";
import { HoldersCard } from "./OverviewInsights";
import { CapitalPanel, CapitalTile } from "./CapitalPanel";
import { Block } from "./ui/Block";
import "./overview.css";

// ---------------- helpers ----------------
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const SHORT_DAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const LONG_DAYS = [
  "Chủ nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];
const dow = (iso: string) => new Date(iso + "T00:00:00Z").getUTCDay();
const mondayOf = (iso: string) => shiftDay(iso, -((dow(iso) + 6) % 7));
const ddmm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const longDay = (iso: string) => `${LONG_DAYS[dow(iso)]}, ${ddmm(iso)}`;
const daysBetween = (a: string, b: string) =>
  Math.round(
    (Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000,
  );
const monthTitle = (m: string) =>
  `Tháng ${Number(m.slice(5, 7))}, ${m.slice(0, 4)}`;
const shiftMonth = (m: string, n: number) => {
  const d = new Date(m + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000)
    return (a / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + "tr";
  if (a >= 1_000) return Math.round(a / 1e3) + "k";
  return String(a);
};
const greeting = () => {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date()),
  );
  return h < 11
    ? "Chào buổi sáng"
    : h < 14
      ? "Chào buổi trưa"
      : h < 18
        ? "Chào buổi chiều"
        : "Chào buổi tối";
};
const store = {
  get<T>(k: string, fallback: T): T {
    try {
      const v = localStorage.getItem("ov:" + k);
      return v ? (JSON.parse(v) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem("ov:" + k, JSON.stringify(v));
    } catch {
      /* private mode */
    }
  },
};

// ---------------- data ----------------
type Base = {
  shopId: string;
  shopName: string;
  reports: Reports;
  customers: CustomerSummary[];
  suppliers: CustomerSummary[];
  upcoming: CalendarResponse; // today .. today+61, plus every overdue item
  pendingIncoming: number;
  cash: CashDrawer | null;
  capital: CapitalSummary | null;
  today: string;
};

function useBase() {
  return useLedgerLoad(
    useCallback(async (): Promise<Base> => {
      const today = calendarToday();
      const [shop, reports, customers, suppliers, upcoming, incoming, cash, capital] =
        await Promise.all([
          api.getShop(),
          api.getReports(),
          api.listCustomers(),
          api.listCustomers({ role: "supplier" }),
          api.getCalendar(today, shiftDay(today, 61)),
          round3.incoming().catch(() => []),
          round3.cash().catch(() => null),
          round3.capital().catch(() => null),
        ]);
      return {
        shopId: shop.id,
        shopName: shop.name,
        reports,
        customers,
        suppliers,
        upcoming: upcoming as CalendarResponse,
        pendingIncoming: incoming.filter((i) => i.status === "pending").length,
        cash,
        capital,
        today,
      };
    }, []),
  );
}

function useRange(from: string, to: string) {
  return useLedgerLoad(
    useCallback(
      async () => (await api.getCalendar(from, to)) as CalendarResponse,
      [from, to],
    ),
  );
}

export type Row = {
  key: string;
  kind: "collect" | "pay";
  partyId: string;
  partyName: string;
  date: string | null;
  amount: number;
  balance: number;
  status: "overdue" | "today" | "week" | "later" | "nodate";
  days: number | null; // date - today
  risk: "low" | "medium" | "high" | null;
};

/** Flatten scheduled items + parties with a balance but no date into sortable rows. */
export function buildRows(
  upcoming: CalendarResponse,
  customers: CustomerSummary[],
  suppliers: CustomerSummary[],
  today: string,
): Row[] {
  const parties = new Map([...customers, ...suppliers].map((p) => [p.id, p]));
  const seen = new Set<string>();
  const rows: Row[] = [...upcoming.overdue, ...upcoming.events].map((e) => {
    seen.add(e.partyId);
    const days = daysBetween(today, e.date);
    const party = parties.get(e.partyId);
    return {
      key: e.id,
      kind: e.kind,
      partyId: e.partyId,
      partyName: e.partyName,
      date: e.date,
      amount: e.amount,
      balance: party?.balance ?? e.amount,
      status:
        days < 0
          ? "overdue"
          : days === 0
            ? "today"
            : days <= 7
              ? "week"
              : "later",
      days,
      risk: party?.role === "customer" ? party.risk.level : null,
    };
  });
  for (const p of [...customers, ...suppliers]) {
    if (p.balance <= 0 || seen.has(p.id)) continue;
    rows.push({
      key: "nodate:" + p.id,
      kind: p.role === "supplier" ? "pay" : "collect",
      partyId: p.id,
      partyName: p.name,
      date: null,
      amount: p.balance,
      balance: p.balance,
      status: "nodate",
      days: null,
      risk: p.role === "customer" ? p.risk.level : null,
    });
  }
  return rows;
}

export type SortKey = "date" | "amount" | "balance" | "name" | "risk";
const RISK_RANK = { high: 3, medium: 2, low: 1 } as const;
export function sortRows(rows: Row[], key: SortKey, dir: 1 | -1): Row[] {
  const cmp = (a: Row, b: Row): number => {
    switch (key) {
      case "date":
        if (a.date === null && b.date === null) return b.amount - a.amount;
        if (a.date === null) return 1; // undated always last
        if (b.date === null) return -1;
        return dir * a.date.localeCompare(b.date) || b.amount - a.amount;
      case "amount":
        return dir * (a.amount - b.amount);
      case "balance":
        return dir * (a.balance - b.balance);
      case "name":
        return dir * a.partyName.localeCompare(b.partyName, "vi");
      case "risk":
        return (
          dir *
            ((a.risk ? RISK_RANK[a.risk] : 0) -
              (b.risk ? RISK_RANK[b.risk] : 0)) || b.amount - a.amount
        );
    }
  };
  return [...rows].sort(cmp);
}

const statusText = (r: Row) =>
  r.status === "nodate"
    ? "Chưa hẹn ngày"
    : r.status === "overdue"
      ? `Quá hạn ${-r.days!} ngày`
      : r.status === "today"
        ? "Hôm nay"
        : r.days === 1
          ? "Ngày mai"
          : `Còn ${r.days} ngày`;

// ---------------- page ----------------
export function OverviewPage() {
  const { data, error, refresh } = useBase();
  const [selected, setSelected] = useState<string>(() => calendarToday());
  const [listFilter, setListFilter] = useState<StatusFilter>("all");
  const listRef = useRef<HTMLDivElement>(null);
  const [mainView, setMainViewState] = useState<"calendar" | "list">(() =>
    store.get<"calendar" | "list">("main", "calendar"),
  );
  const setMainView = (v: "calendar" | "list") => {
    setMainViewState(v);
    store.set("main", v);
  };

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
      <div className="page-content ov" aria-busy="true">
        <div className="ov-kpis">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card ov-skel" />
          ))}
        </div>
        <div className="card ov-skel ov-skel-cal" />
      </div>
    );
  if (!data.customers.length && !data.suppliers.length)
    return <WelcomeScreen />;

  const jumpToList = (f: StatusFilter) => {
    setListFilter(f);
    setMainView("list");
    requestAnimationFrame(() =>
      listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const listCount = buildRows(
    data.upcoming,
    data.customers,
    data.suppliers,
    data.today,
  ).length;

  return (
    <div className="page-content ov">
      <header className="ov-head">
        <div>
          <span className="ov-eyebrow">
            {data.shopName} · {longDay(data.today)}
          </span>
          <h1>{greeting()}</h1>
          <TodaySentence data={data} />
        </div>
        <Link className="button" href="/reports">
          Báo cáo đầy đủ →
        </Link>
      </header>

      <Block
        id="ov-todo"
        className="ov-todo"
        title="Hôm nay cần làm"
        desc="Việc gấp nhất từ sổ: thu theo hẹn, nhắc khách quá hẹn, trả nhà cung cấp."
      >
        <TodoPanel shopId={data.shopId} customers={data.customers} compact />
      </Block>

      <MoneyBlock data={data} onJump={jumpToList} />

      <Block
        id="ov-calendar"
        title="Lịch thu – trả"
        desc="Bấm một ngày để xem ai hẹn trả và hạn trả nhà cung cấp."
      >
        <div className="ov-cal-layout">
          <div className="ov-primary">
            <div className="ov-viewbar" role="tablist" aria-label="Kiểu xem">
              {(
                [
                  ["calendar", "Lịch tháng"],
                  ["list", "Danh sách khoản"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={mainView === k}
                  onClick={() => setMainView(k)}
                >
                  {label}
                  {k === "list" && (
                    <span className="ov-count">{listCount}</span>
                  )}
                </button>
              ))}
            </div>
            {mainView === "calendar" ? (
              <CalendarBoard
                today={data.today}
                selected={selected}
                onSelect={setSelected}
              />
            ) : (
              <div
                ref={listRef}
                className="ov-list-section"
                aria-labelledby="ov-list-title"
              >
                <ItemsTable
                  data={data}
                  filter={listFilter}
                  onFilter={setListFilter}
                  onPickDate={(d) => {
                    setSelected(d);
                    setMainView("calendar");
                  }}
                />
              </div>
            )}
          </div>
          <DayPanel day={selected} today={data.today} />
        </div>
      </Block>

      <Block
        id="ov-attention"
        title="Ai cần chú ý"
        desc="Khách đã quá hẹn và nhà cung cấp sắp đến hạn trong 7 ngày."
      >
        <div className="blk-2">
          <AttentionCustomers data={data} />
          <AttentionSuppliers data={data} />
        </div>
      </Block>

      <Block
        id="ov-analysis"
        title="Phân tích"
        desc="Tiền đang nằm ở đâu và vốn có đủ cho các khoản phải trả không."
      >
        <div className="blk-2">
          <HoldersCard customers={data.customers} reports={data.reports} />
          <CoverCard data={data} />
        </div>
      </Block>

      <details className="card ov-incoming" id="incoming">
        <summary>
          <span>
            <b>Tiền về chờ gạch sổ</b>
            <small>
              {data.pendingIncoming
                ? `${data.pendingIncoming} khoản chuyển khoản chờ xác nhận`
                : "Đối chiếu chuyển khoản với khoản khách đã thanh toán"}
            </small>
          </span>
          {data.pendingIncoming > 0 && (
            <span className="ov-badge-count">{data.pendingIncoming}</span>
          )}
        </summary>
        <div className="ov-incoming-body">
          <Incoming />
        </div>
      </details>
    </div>
  );
}

function TodaySentence({ data }: { data: Base }) {
  const today = data.upcoming.events.filter((e) => e.date === data.today);
  const c = today.filter((e) => e.kind === "collect");
  const p = today.filter((e) => e.kind === "pay");
  if (!today.length)
    return <p className="ov-lede">Hôm nay không có lời hẹn hay hạn trả nào.</p>;
  return (
    <p className="ov-lede">
      Hôm nay{" "}
      {c.length > 0 && (
        <>
          có <b className="ov-in">{c.length} khách</b> hẹn trả{" "}
          <b className="ov-in">
            {formatVnd(c.reduce((s, e) => s + e.amount, 0))}
          </b>
        </>
      )}
      {c.length > 0 && p.length > 0 && " và "}
      {p.length > 0 && (
        <>
          cần trả{" "}
          <b className="ov-out">
            {formatVnd(p.reduce((s, e) => s + e.amount, 0))}
          </b>{" "}
          cho {p.length} nhà cung cấp
        </>
      )}
      .
    </p>
  );
}

// ---------------- Tình hình tiền ----------------
function MoneyBlock({
  data,
  onJump,
}: {
  data: Base;
  onJump: (f: StatusFilter) => void;
}) {
  const { canWrite } = useLedgerActions();
  const [open, setOpen] = useState(false);
  const [capital, setCapital] = useState<CapitalSummary | null>(data.capital);
  const [seen, setSeen] = useState(data.capital);
  if (seen !== data.capital) {
    // Số mới từ server (sau khi sổ đổi) thay cho bản lạc quan.
    setSeen(data.capital);
    setCapital(data.capital);
  }
  const r = data.reports;
  const od = data.upcoming.overdue;
  const odC = od.filter((e) => e.kind === "collect");
  const odP = od.filter((e) => e.kind === "pay");
  const bookMax = Math.max(r.totalOutstanding, r.totalPayable, 1);
  const cash = data.cash;
  const coverage =
    cash && r.totalPayable ? Math.round((cash.total / r.totalPayable) * 100) : null;
  return (
    <Block
      id="nguon-von"
      className="ov-money"
      title="Tình hình tiền"
      desc="Phải thu, phải trả, quá hạn, nguồn vốn và tiền đang có — bấm từng ô để xem chi tiết."
    >
      <div className="ov-kpis">
        <Link href="/customers" className="card ov-kpi">
          <span className="ov-kpi-label">
            <i className="ov-dot in" aria-hidden="true" /> Phải thu
          </span>
          <strong className="ov-kpi-value ov-in" data-testid="total-receivable">
            {formatVnd(r.totalOutstanding)}
          </strong>
          <span className="ov-kpi-sub">
            {data.customers.filter((c) => c.balance > 0).length} khách còn số dư
            <br />7 ngày tới hẹn trả{" "}
            <span data-testid="collect-week">{formatVnd(r.collectWithin7Days)}</span>
          </span>
          <span className="ov-meter">
            <i className="in" style={{ width: (r.totalOutstanding / bookMax) * 100 + "%" }} />
          </span>
        </Link>
        <Link href="/suppliers" className="card ov-kpi">
          <span className="ov-kpi-label">
            <i className="ov-dot out" aria-hidden="true" /> Phải trả
          </span>
          <strong className="ov-kpi-value ov-out" data-testid="total-payable">
            {formatVnd(r.totalPayable)}
          </strong>
          <span className="ov-kpi-sub">
            {data.suppliers.filter((c) => c.balance > 0).length} nhà cung cấp
            <br />7 ngày tới cần trả{" "}
            <span data-testid="pay-week">{formatVnd(r.dueWithin7Days)}</span>
          </span>
          <span className="ov-meter">
            <i className="out" style={{ width: (r.totalPayable / bookMax) * 100 + "%" }} />
          </span>
        </Link>
        <button
          type="button"
          className={"card ov-kpi" + (od.length ? " alert" : "")}
          onClick={() => onJump("overdue")}
        >
          <span className="ov-kpi-label">
            <i className="ov-dot od" aria-hidden="true" /> Nợ quá hạn
          </span>
          <strong className="ov-kpi-value">
            {od.length ? `${od.length} khoản` : "Không có"}
          </strong>
          <span className="ov-kpi-sub">
            {odC.length > 0 && (
              <>
                Thu {formatVnd(odC.reduce((s, e) => s + e.amount, 0))} · {odC.length} khách
                <br />
              </>
            )}
            {odP.length > 0 && (
              <>
                Trả {formatVnd(odP.reduce((s, e) => s + e.amount, 0))} · {odP.length} NCC
              </>
            )}
            {!od.length && "Mọi lời hẹn đều đúng hạn"}
          </span>
          {od.length > 0 && <span className="ov-kpi-cta">Xem danh sách →</span>}
        </button>
        <CapitalTile
          summary={capital}
          open={open}
          controls="ov-capital-panel"
          onToggle={() => setOpen((v) => !v)}
        />
        <Link href="/reports#dong-tien" className="card ov-kpi">
          <span className="ov-kpi-label">Tiền đang có</span>
          <strong className="ov-kpi-value" data-testid="cash-total">
            {cash?.updatedAt ? formatVnd(cash.total) : "Chưa nhập"}
          </strong>
          <span className="ov-kpi-sub">
            {!cash?.updatedAt
              ? "Nhập tiền mặt và tài khoản"
              : coverage === null
                ? "Không có khoản phải trả"
                : coverage >= 100
                  ? `Đủ trả hết nhà cung cấp (${coverage}%)`
                  : `Đủ ${coverage}% số phải trả`}
          </span>
          {cash?.updatedAt && coverage !== null && (
            <span className="ov-meter">
              <i
                className={coverage >= 100 ? "in" : "out"}
                style={{ width: Math.min(100, coverage) + "%" }}
              />
            </span>
          )}
        </Link>
      </div>
      <CapitalPanel
        id="ov-capital-panel"
        open={open}
        summary={capital}
        canWrite={canWrite}
        onSummary={setCapital}
        onClose={() => setOpen(false)}
      />
    </Block>
  );
}

// ---------------- Ai cần chú ý ----------------
type Who = { id: string; name: string; amount: number; date: string; od: boolean };
function groupByParty(events: CalendarEvent[]): Who[] {
  const m = new Map<string, Who>();
  for (const e of events) {
    const w = m.get(e.partyId);
    if (w) {
      w.amount += e.amount;
      if (e.date < w.date) w.date = e.date;
      w.od ||= e.status === "overdue";
    } else
      m.set(e.partyId, {
        id: e.partyId,
        name: e.partyName,
        amount: e.amount,
        date: e.date,
        od: e.status === "overdue",
      });
  }
  return [...m.values()];
}
function AttentionCustomers({ data }: { data: Base }) {
  const late = groupByParty(
    data.upcoming.overdue.filter((e) => e.kind === "collect"),
  ).sort((a, b) => b.amount - a.amount);
  const lateIds = new Set(late.map((w) => w.id));
  const risky = data.customers
    .filter((c) => c.balance > 0 && c.risk.level === "high" && !lateIds.has(c.id))
    .sort((a, b) => b.balance - a.balance);
  const rows = [
    ...late.map((w) => ({
      ...w,
      sub: `Quá hẹn ${daysBetween(w.date, data.today)} ngày · từ ${ddmm(w.date)}`,
    })),
    ...risky.map((c) => ({
      id: c.id,
      name: c.name,
      amount: c.balance,
      od: false,
      date: "",
      sub: "Rủi ro cao · " + c.risk.explanation,
    })),
  ].slice(0, 5);
  return (
    <section className="card ov-attn" aria-labelledby="ov-attn-c">
      <header className="ov-attn-head">
        <h3 id="ov-attn-c">Khách quá hẹn</h3>
        <span className="ov-muted ov-small">
          {late.length
            ? `${late.length} khách · ${formatVnd(late.reduce((s, w) => s + w.amount, 0))}`
            : "Không có khách quá hẹn"}
        </span>
      </header>
      {!rows.length ? (
        <p className="ov-muted">Mọi khách đều đúng hẹn. Tuyệt vời!</p>
      ) : (
        <ul className="ov-attn-list">
          {rows.map((w) => (
            <li key={w.id}>
              <span className="ov-avatar collect" aria-hidden="true">
                {initials(w.name)}
              </span>
              <span className="ov-ev-body">
                <Link href={"/customers/" + w.id} className="ov-ev-name">
                  {w.name}
                </Link>
                <small className={w.od ? "ov-od-text" : ""}>{w.sub}</small>
              </span>
              <b className="ov-ev-amt ov-in">{formatVnd(w.amount)}</b>
              <span className="ov-ev-actions">
                <DueActions kind="collect" partyId={w.id} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link className="ov-attn-more" href="/customers">
        Xem tất cả khách →
      </Link>
    </section>
  );
}
function AttentionSuppliers({ data }: { data: Base }) {
  const until = shiftDay(data.today, 7);
  const rows = groupByParty([
    ...data.upcoming.overdue.filter((e) => e.kind === "pay"),
    ...data.upcoming.events.filter((e) => e.kind === "pay" && e.date <= until),
  ])
    .sort((a, b) => Number(b.od) - Number(a.od) || a.date.localeCompare(b.date))
    .slice(0, 5);
  const total = rows.reduce((s, w) => s + w.amount, 0);
  return (
    <section className="card ov-attn" aria-labelledby="ov-attn-s">
      <header className="ov-attn-head">
        <h3 id="ov-attn-s">Nhà cung cấp sắp đến hạn</h3>
        <span className="ov-muted ov-small">
          {rows.length ? `${rows.length} NCC · ${formatVnd(total)}` : "7 ngày tới không có hạn trả"}
        </span>
      </header>
      {!rows.length ? (
        <p className="ov-muted">Chưa có hạn trả nào trong 7 ngày tới.</p>
      ) : (
        <ul className="ov-attn-list">
          {rows.map((w) => {
            const d = daysBetween(data.today, w.date);
            return (
              <li key={w.id}>
                <span className="ov-avatar pay" aria-hidden="true">
                  {initials(w.name)}
                </span>
                <span className="ov-ev-body">
                  <Link href={"/suppliers/" + w.id} className="ov-ev-name">
                    {w.name}
                  </Link>
                  <small className={w.od ? "ov-od-text" : ""}>
                    {w.od
                      ? `Quá hạn ${-d} ngày · từ ${ddmm(w.date)}`
                      : d === 0
                        ? "Đến hạn hôm nay"
                        : `Đến hạn ${ddmm(w.date)} · còn ${d} ngày`}
                  </small>
                </span>
                <b className="ov-ev-amt ov-out">{formatVnd(w.amount)}</b>
                <span className="ov-ev-actions">
                  <DueActions kind="pay" partyId={w.id} />
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Link className="ov-attn-more" href="/suppliers">
        Xem tất cả nhà cung cấp →
      </Link>
    </section>
  );
}

// ---------------- Phân tích: vốn so với phải trả ----------------
function CoverCard({ data }: { data: Base }) {
  const c = data.capital;
  const r = data.reports;
  const cash = data.cash?.updatedAt ? data.cash.total : null;
  const week = c?.week ?? {
    cashOnHand: cash ?? 0,
    collect: r.collectWithin7Days,
    pay: r.dueWithin7Days,
    gap: (cash ?? 0) + r.collectWithin7Days - r.dueWithin7Days,
  };
  const max = Math.max(week.cashOnHand + week.collect, week.pay, 1);
  return (
    <article className="card ov-cover" aria-labelledby="ov-cover-title">
      <header className="oi-head">
        <div>
          <h3 id="ov-cover-title">Đủ tiền trả nhà cung cấp 7 ngày tới?</h3>
          <p>
            {cash === null
              ? "Nhập tiền đang có để Modebt so với lịch trả."
              : week.pay === 0
                ? "7 ngày tới chưa có hạn trả nhà cung cấp."
                : week.gap >= 0
                  ? <>Đủ, còn dư <b className="ov-in">{formatVnd(week.gap)}</b></>
                  : <>Còn thiếu <b className="ov-od-text">{formatVnd(-week.gap)}</b></>}
          </p>
        </div>
      </header>
      <div className="ov-cover-bars" aria-hidden="true">
        <span>Có</span>
        <span className="ov-cover-track">
          <i className="cash" style={{ width: (week.cashOnHand / max) * 100 + "%" }} />
          <i className="in" style={{ width: (week.collect / max) * 100 + "%" }} />
        </span>
        <span>Trả</span>
        <span className="ov-cover-track">
          <i className="out" style={{ width: (week.pay / max) * 100 + "%" }} />
        </span>
      </div>
      <dl className="ov-cover-grid">
        <div>
          <dt>Tiền đang có</dt>
          <dd>{cash === null ? "—" : formatVnd(week.cashOnHand)}</dd>
        </div>
        <div>
          <dt>Khách hẹn trả</dt>
          <dd className="ov-in">{formatVnd(week.collect)}</dd>
        </div>
        <div>
          <dt>Cần trả NCC</dt>
          <dd className="ov-out">{formatVnd(week.pay)}</dd>
        </div>
        <div>
          <dt>Vốn lưu động</dt>
          <dd className={c && c.workingCapital < 0 ? "ov-od-text" : ""}>
            {c ? (c.workingCapital < 0 ? "−" : "") + formatVnd(Math.abs(c.workingCapital)) : "—"}
          </dd>
        </div>
      </dl>
      <p className="oi-foot">
        {c?.sources.length
          ? c.sentence
          : "Vốn lưu động = tiền đang có + phải thu − phải trả."}{" "}
        <a href="#nguon-von">Nguồn vốn ↑</a>
      </p>
    </article>
  );
}

// ---------------- Calendar ----------------
type View = "month" | "week";
type KindFilter = "all" | "collect" | "pay";

function CalendarBoard({
  today,
  selected,
  onSelect,
}: {
  today: string;
  selected: string;
  onSelect: (d: string) => void;
}) {
  const [view, setView] = useState<View>(() =>
    store.get<View>("view", "month"),
  );
  const [kind, setKind] = useState<KindFilter>(() =>
    store.get<KindFilter>("kind", "all"),
  );
  const [anchor, setAnchor] = useState(today); // any day inside the visible period
  useEffect(() => store.set("view", view), [view]);
  useEffect(() => store.set("kind", kind), [kind]);

  const month = anchor.slice(0, 7);
  const gridStart =
    view === "month" ? mondayOf(month + "-01") : mondayOf(anchor);
  const days = Array.from({ length: view === "month" ? 42 : 7 }, (_, i) =>
    shiftDay(gridStart, i),
  );
  const { data } = useRange(days[0], days.at(-1)!);

  const byDay = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of [...(data?.events ?? []), ...(data?.overdue ?? [])]) {
      if (kind !== "all" && e.kind !== kind) continue;
      const list = m.get(e.date) ?? [];
      list.push(e);
      m.set(e.date, list);
    }
    return m;
  }, [data, kind]);
  const dayMax = Math.max(
    1,
    ...[...byDay.values()].map((l) =>
      Math.max(
        l.filter((e) => e.kind === "collect").reduce((s, e) => s + e.amount, 0),
        l.filter((e) => e.kind === "pay").reduce((s, e) => s + e.amount, 0),
      ),
    ),
  );
  const dayTotalMax = Math.max(
    1,
    ...[...byDay.values()].map((l) => l.reduce((s, e) => s + e.amount, 0)),
  );
  const inPeriod = days.filter((d) => view === "week" || d.startsWith(month));
  const sum = (k: "collect" | "pay") =>
    inPeriod.reduce(
      (s, d) =>
        s +
        (byDay.get(d) ?? [])
          .filter((e) => e.kind === k)
          .reduce((a, e) => a + e.amount, 0),
      0,
    );
  const periodIn = sum("collect");
  const periodOut = sum("pay");

  const go = (n: number) =>
    setAnchor(
      view === "month" ? shiftMonth(month, n) + "-01" : shiftDay(anchor, 7 * n),
    );
  const title =
    view === "month"
      ? monthTitle(month)
      : `${ddmm(days[0])} – ${ddmm(days[6])}/${days[6].slice(0, 4)}`;

  const gridRef = useRef<HTMLDivElement>(null);
  const onKey = (e: React.KeyboardEvent) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[
      e.key
    ];
    if (delta === undefined) return;
    e.preventDefault();
    const next = shiftDay(selected, delta);
    onSelect(next);
    if (!days.includes(next)) setAnchor(next);
    requestAnimationFrame(() =>
      gridRef.current
        ?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)
        ?.focus(),
    );
  };

  return (
    <section className="card ov-cal" aria-label="Lịch thu trả">
      <div className="ov-cal-bar">
        <div className="ov-cal-nav">
          <button
            type="button"
            aria-label={view === "month" ? "Tháng trước" : "Tuần trước"}
            onClick={() => go(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => {
              setAnchor(today);
              onSelect(today);
            }}
          >
            Hôm nay
          </button>
          <button
            type="button"
            aria-label={view === "month" ? "Tháng sau" : "Tuần sau"}
            onClick={() => go(1)}
          >
            ›
          </button>
          <h3 aria-live="polite">{title}</h3>
        </div>
        <div className="ov-cal-tools">
          <Seg
            label="Lọc"
            value={kind}
            onChange={setKind}
            options={[
              ["all", "Tất cả"],
              ["collect", "Thu"],
              ["pay", "Trả"],
            ]}
          />
          <Seg
            label="Kiểu xem"
            value={view}
            onChange={(v) => {
              setView(v);
              setAnchor(selected);
            }}
            options={[
              ["month", "Tháng"],
              ["week", "Tuần"],
            ]}
          />
        </div>
      </div>

      <div className="ov-cal-sum">
        <span>
          <i className="ov-dot in" /> Phải thu{" "}
          <b className="ov-in">+{formatVnd(periodIn)}</b>
        </span>
        <span>
          <i className="ov-dot out" /> Phải trả{" "}
          <b className="ov-out">−{formatVnd(periodOut)}</b>
        </span>
        <span>
          Chênh lệch{" "}
          <b className={periodIn - periodOut < 0 ? "ov-out" : ""}>
            {periodIn - periodOut < 0 ? "−" : "+"}
            {formatVnd(Math.abs(periodIn - periodOut))}
          </b>
        </span>
        <span className="ov-legend-cells" aria-hidden="true">
          <span>
            <i className="ov-sw-cell ev-in" /> Phải thu
          </span>
          <span>
            <i className="ov-sw-cell ev-out" /> Phải trả
          </span>
          <span>
            <i className="ov-sw-cell ev-mix" /> Cả hai
          </span>
          <span>
            <i className="ov-sw-cell ev-od" /> Quá hạn
          </span>
          <span className="ov-legend-note">
            Tô màu 7 ngày tới · màu đậm = số tiền lớn
          </span>
        </span>
      </div>

      <div
        className={"ov-grid " + view}
        role="grid"
        aria-label={view === "month" ? "Lịch tháng" : "Lịch tuần"}
        ref={gridRef}
        onKeyDown={onKey}
      >
        <div className="ov-grid-head" role="row">
          {WEEKDAYS.map((w) => (
            <span key={w} role="columnheader">
              {w}
            </span>
          ))}
        </div>
        <div className="ov-grid-body" role="rowgroup">
          {days.map((d) => {
            const list = (byDay.get(d) ?? []).sort(
              (a, b) => b.amount - a.amount,
            );
            const tIn = list
              .filter((e) => e.kind === "collect")
              .reduce((s, e) => s + e.amount, 0);
            const tOut = list
              .filter((e) => e.kind === "pay")
              .reduce((s, e) => s + e.amount, 0);
            const outside = view === "month" && !d.startsWith(month);
            const shown = view === "week" ? list : list.slice(0, 2);
            const ahead = daysBetween(today, d);
            const overdue = list.some((e) => e.status === "overdue");
            const flow =
              tIn > 0 && tOut > 0
                ? "ev-mix"
                : tIn > 0
                  ? "ev-in"
                  : tOut > 0
                    ? "ev-out"
                    : "";
            const share = (tIn + tOut) / dayTotalMax;
            const level = !flow
              ? ""
              : share > 0.66
                ? "l3"
                : share > 0.33
                  ? "l2"
                  : "l1";
            const soon = !!flow && ahead >= 0 && ahead <= 7;
            return (
              <button
                key={d}
                type="button"
                role="gridcell"
                data-date={d}
                tabIndex={d === selected ? 0 : -1}
                aria-selected={d === selected}
                aria-label={`${longDay(d)}: ${list.length ? `${list.length} khoản, thu ${formatVnd(tIn)}, trả ${formatVnd(tOut)}` : "không có khoản"}`}
                className={[
                  "ov-day",
                  outside && "outside",
                  d === today && "today",
                  d < today && "past",
                  d === selected && "selected",
                  dow(d) % 6 === 0 && "weekend",
                  overdue ? "ev-od" : soon ? flow : "",
                  !overdue && soon && level,
                  soon && "soon",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => onSelect(d)}
              >
                <span className="ov-day-top">
                  <span className="ov-day-num">{Number(d.slice(8))}</span>
                  {soon && ahead > 0 && (
                    <span className="ov-soon-tag">
                      {ahead === 1 ? "Mai" : `${ahead} ngày`}
                    </span>
                  )}
                  {list.some((e) => e.status === "overdue") && (
                    <span className="ov-od-flag" aria-hidden="true">
                      !
                    </span>
                  )}
                </span>
                <span className="ov-chips">
                  {shown.map((e) => (
                    <span
                      key={e.id}
                      data-kind={e.kind}
                      className={
                        "ov-chip " +
                        e.kind +
                        (e.status === "overdue" ? " od" : "")
                      }
                    >
                      <span className="ov-chip-name">{e.partyName}</span>
                      {view === "week" && (
                        <span className="ov-chip-amt">{compact(e.amount)}</span>
                      )}
                    </span>
                  ))}
                  {list.length > shown.length && (
                    <span className="ov-more">
                      +{list.length - shown.length} khác
                    </span>
                  )}
                </span>
                <span className="ov-dots" aria-hidden="true">
                  {list.slice(0, 4).map((e) => (
                    <i
                      key={e.id}
                      className={
                        "ov-dot " +
                        (e.status === "overdue"
                          ? "od"
                          : e.kind === "collect"
                            ? "in"
                            : "out")
                      }
                    />
                  ))}
                </span>
                {(tIn > 0 || tOut > 0) && (
                  <span className="ov-day-sum" aria-hidden="true">
                    {tIn > 0 && <b className="ov-in">+{compact(tIn)}</b>}
                    {tOut > 0 && <b className="ov-out">−{compact(tOut)}</b>}
                  </span>
                )}
                {(tIn > 0 || tOut > 0) && (
                  <span className="ov-day-bars" aria-hidden="true">
                    {tIn > 0 && (
                      <i
                        className="in"
                        style={{ width: (tIn / dayMax) * 100 + "%" }}
                      />
                    )}
                    {tOut > 0 && (
                      <i
                        className="out"
                        style={{ width: (tOut / dayMax) * 100 + "%" }}
                      />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Seg<T extends string>({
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
    <div className="ov-seg" role="group" aria-label={label}>
      {options.map(([v, t]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

// ---------------- Side panels ----------------
function DayPanel({ day, today }: { day: string; today: string }) {
  const { data } = useRange(day, day);
  const events = [...(data?.events ?? [])].sort((a, b) =>
    a.kind === b.kind ? b.amount - a.amount : a.kind === "collect" ? -1 : 1,
  );
  const tIn = events
    .filter((e) => e.kind === "collect")
    .reduce((s, e) => s + e.amount, 0);
  const tOut = events
    .filter((e) => e.kind === "pay")
    .reduce((s, e) => s + e.amount, 0);
  const rel = daysBetween(today, day);
  return (
    <section
      className="card ov-daypanel"
      aria-live="polite"
      aria-label="Chi tiết ngày đã chọn"
    >
      <header>
        <span className="ov-eyebrow">
          {rel === 0
            ? "Hôm nay"
            : rel === 1
              ? "Ngày mai"
              : rel === -1
                ? "Hôm qua"
                : rel > 0
                  ? `${rel} ngày nữa`
                  : `${-rel} ngày trước`}
        </span>
        <h3>{longDay(day)}</h3>
      </header>
      <div className="ov-day-totals">
        <div>
          <span>Phải thu</span>
          <b className="ov-in">{tIn ? `+${formatVnd(tIn)}` : "—"}</b>
        </div>
        <div>
          <span>Phải trả</span>
          <b className="ov-out">{tOut ? `−${formatVnd(tOut)}` : "—"}</b>
        </div>
      </div>
      {!data && <p className="ov-muted">Đang tải…</p>}
      {data && !events.length && (
        <div className="ov-empty">
          <p>Không có lời hẹn hay hạn trả nào trong ngày này.</p>
          <Link href="/customers">Ghi lời hẹn cho khách →</Link>
        </div>
      )}
      <ul className="ov-events">
        {events.map((e) => (
          <li key={e.id} className={e.kind}>
            <span className={"ov-avatar " + e.kind} aria-hidden="true">
              {initials(e.partyName)}
            </span>
            <span className="ov-ev-body">
              <Link
                href={
                  (e.kind === "pay" ? "/suppliers/" : "/customers/") + e.partyId
                }
                className="ov-ev-name"
              >
                {e.partyName}
              </Link>
              <small>
                {e.kind === "collect"
                  ? "Khách hẹn trả"
                  : "Hạn trả nhà cung cấp"}
                {e.status === "overdue" && (
                  <b className="ov-od-text"> · Quá hạn</b>
                )}
              </small>
            </span>
            <b
              className={
                "ov-ev-amt " + (e.kind === "collect" ? "ov-in" : "ov-out")
              }
            >
              {e.kind === "collect" ? "+" : "−"}
              {formatVnd(e.amount)}
            </b>
            <span className="ov-ev-actions">
              <DueActions kind={e.kind} partyId={e.partyId} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------- Items table with sort ----------------
type StatusFilter = "all" | "overdue" | "today" | "week" | "later" | "nodate";
const STATUS_TABS: [StatusFilter, string][] = [
  ["all", "Tất cả"],
  ["overdue", "Quá hạn"],
  ["today", "Hôm nay"],
  ["week", "7 ngày tới"],
  ["later", "Sau đó"],
  ["nodate", "Chưa hẹn"],
];
const SORTS: [SortKey, 1 | -1, string][] = [
  ["date", 1, "Ngày gần nhất"],
  ["amount", -1, "Số tiền lớn nhất"],
  ["balance", -1, "Số dư lớn nhất"],
  ["risk", -1, "Rủi ro cao trước"],
  ["name", 1, "Tên A → Z"],
];
const PAGE = 15;

function ItemsTable({
  data,
  filter,
  onFilter,
  onPickDate,
}: {
  data: Base;
  filter: StatusFilter;
  onFilter: (f: StatusFilter) => void;
  onPickDate: (d: string) => void;
}) {
  const all = useMemo(
    () => buildRows(data.upcoming, data.customers, data.suppliers, data.today),
    [data],
  );
  const [kind, setKind] = useState<KindFilter>("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>(() =>
    store.get("sort", { key: "date" as SortKey, dir: 1 as 1 | -1 }),
  );
  useEffect(() => store.set("sort", sort), [sort]);
  // "Xem thêm" page size resets whenever the filter or sort changes.
  const sig = [filter, kind, q, sort.key, sort.dir].join("|");
  const [paging, setPaging] = useState({ sig, n: PAGE });
  const limit = paging.sig === sig ? paging.n : PAGE;

  const base = all.filter(
    (r) =>
      (kind === "all" || r.kind === kind) &&
      (!q.trim() || r.partyName.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const counts = Object.fromEntries(
    STATUS_TABS.map(([k]) => [
      k,
      k === "all"
        ? base.length
        : base.filter((r) =>
            k === "week" ? r.status === "week" : r.status === k,
          ).length,
    ]),
  ) as Record<StatusFilter, number>;
  const rows = sortRows(
    base.filter((r) => filter === "all" || r.status === filter),
    sort.key,
    sort.dir,
  );
  const total = rows.reduce(
    (s, r) => s + (r.kind === "collect" ? r.amount : -r.amount),
    0,
  );
  const tIn = rows
    .filter((r) => r.kind === "collect")
    .reduce((s, r) => s + r.amount, 0);
  const tOut = rows
    .filter((r) => r.kind === "pay")
    .reduce((s, r) => s + r.amount, 0);

  const header = (key: SortKey, label: string, align = "") => {
    const active = sort.key === key;
    return (
      <th
        className={align}
        aria-sort={
          active ? (sort.dir === 1 ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          className={"ov-th" + (active ? " active" : "")}
          onClick={() =>
            setSort(
              active
                ? { key, dir: (sort.dir * -1) as 1 | -1 }
                : { key, dir: key === "name" || key === "date" ? 1 : -1 },
            )
          }
        >
          {label}
          <span aria-hidden="true">
            {active ? (sort.dir === 1 ? "↑" : "↓") : "↕"}
          </span>
        </button>
      </th>
    );
  };

  return (
    <div className="card ov-items">
      <header className="ov-items-head">
        <div>
          <h3 id="ov-list-title">Tất cả khoản thu – trả</h3>
          <p className="ov-muted">
            {rows.length} khoản · thu <b className="ov-in">{formatVnd(tIn)}</b>{" "}
            · trả <b className="ov-out">{formatVnd(tOut)}</b> · chênh{" "}
            <b>{(total < 0 ? "−" : "+") + formatVnd(Math.abs(total))}</b>
          </p>
        </div>
        <div className="ov-items-tools">
          <label className="ov-search">
            <span className="sr-only">Tìm theo tên</span>
            <input
              type="search"
              placeholder="Tìm khách, nhà cung cấp…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <Seg
            label="Loại"
            value={kind}
            onChange={setKind}
            options={[
              ["all", "Tất cả"],
              ["collect", "Cần thu"],
              ["pay", "Cần trả"],
            ]}
          />
          <label className="ov-sort">
            <span>Sắp xếp</span>
            <select
              value={sort.key + ":" + sort.dir}
              onChange={(e) => {
                const [k, d] = e.target.value.split(":");
                setSort({ key: k as SortKey, dir: Number(d) as 1 | -1 });
              }}
            >
              {SORTS.map(([k, d, label]) => (
                <option key={k + d} value={k + ":" + d}>
                  {label}
                </option>
              ))}
              {!SORTS.some(([k, d]) => k === sort.key && d === sort.dir) && (
                <option value={sort.key + ":" + sort.dir}>Tùy chỉnh</option>
              )}
            </select>
          </label>
        </div>
      </header>

      <div className="ov-tabs" role="tablist" aria-label="Trạng thái">
        {STATUS_TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={filter === k}
            className={k === "overdue" && counts.overdue ? "od" : ""}
            onClick={() => onFilter(k)}
          >
            {label} <span className="ov-count">{counts[k]}</span>
          </button>
        ))}
      </div>

      {!rows.length ? (
        <p className="ov-empty">Không có khoản nào khớp bộ lọc.</p>
      ) : (
        <div className="ov-table-wrap">
          <table className="ov-table">
            <thead>
              <tr>
                {header("name", "Đối tác")}
                {header("date", "Ngày hẹn")}
                <th>Trạng thái</th>
                {header("amount", "Khoản này", "num")}
                {header("balance", "Tổng số dư", "num")}
                {header("risk", "Rủi ro")}
                <th className="act">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((r) => (
                <tr key={r.key} className={r.status}>
                  <td>
                    <span className="ov-party">
                      <span
                        className={"ov-avatar sm " + r.kind}
                        aria-hidden="true"
                      >
                        {initials(r.partyName)}
                      </span>
                      <span>
                        <Link
                          href={
                            (r.kind === "pay" ? "/suppliers/" : "/customers/") +
                            r.partyId
                          }
                        >
                          {r.partyName}
                        </Link>
                        <small className={"ov-tag " + r.kind}>
                          {r.kind === "collect" ? "Cần thu" : "Cần trả"}
                        </small>
                      </span>
                    </span>
                  </td>
                  <td data-label="Ngày hẹn">
                    {r.date ? (
                      <button
                        type="button"
                        className="ov-datebtn"
                        onClick={() => onPickDate(r.date!)}
                        title="Xem trên lịch"
                      >
                        {SHORT_DAYS[dow(r.date)]} {ddmm(r.date)}
                      </button>
                    ) : (
                      <span className="ov-muted">—</span>
                    )}
                  </td>
                  <td data-label="Trạng thái">
                    <span className={"ov-badge " + r.status}>
                      {statusText(r)}
                    </span>
                  </td>
                  <td
                    className={
                      "num " + (r.kind === "collect" ? "ov-in" : "ov-out")
                    }
                    data-label="Khoản này"
                  >
                    {r.kind === "collect" ? "+" : "−"}
                    {formatVnd(r.amount)}
                  </td>
                  <td className="num" data-label="Tổng số dư">
                    {formatVnd(r.balance)}
                  </td>
                  <td data-label="Rủi ro">
                    {r.risk ? (
                      <span className={"ov-risk " + r.risk}>
                        {r.risk === "high"
                          ? "! Cao"
                          : r.risk === "medium"
                            ? "• Vừa"
                            : "✓ Thấp"}
                      </span>
                    ) : (
                      <span className="ov-muted">—</span>
                    )}
                  </td>
                  <td className="act">
                    <DueActions kind={r.kind} partyId={r.partyId} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > limit && (
        <button
          type="button"
          className="ov-more-btn"
          onClick={() => setPaging({ sig, n: limit + PAGE })}
        >
          Xem thêm {Math.min(PAGE, rows.length - limit)} khoản (
          {rows.length - limit} còn lại)
        </button>
      )}
    </div>
  );
}
