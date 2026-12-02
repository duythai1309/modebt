"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import type {
  CalendarResponse,
  CashDrawer,
  CustomerSummary,
  PayableDue,
  Entry,
  PartyRole,
  Promise_,
  Reports,
  Weekly,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { round3 } from "@/lib/client/round3";
import { setPayableReminder } from "@/lib/client/payable-reminders";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { formatDay, formatVnd } from "@/lib/core/format";
import { calendarToday, shiftDay } from "@/lib/core/calendar";
import {
  contactReason,
  dueDays,
  dueLabel,
  initials,
  increase,
  labels,
  partyPath,
} from "@/lib/client/display";
import { LastReminderNote } from "@/components/customer/LastReminderNote";
import { PromiseSheet } from "@/components/customer/PromiseSheet";
import { ShareLinkButton } from "@/components/customer/ShareLinkButton";
import { VoidSheet } from "@/components/customer/VoidSheet";
import { AddCustomerSheet } from "@/components/home/AddCustomerSheet";
import "./party.css";
import { Donut, Kpi, PageHead, Panel, SplitBar } from "./ui/Panel";
import { BalancedColumns, type Filler } from "./ui/Balanced";
import { Block } from "./ui/Block";
import { FinancialOffers } from "./Round3";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  HandCoins,
  ListOrdered,
  PieChart,
  ShoppingBag,
  ShieldAlert,
  Truck,
  Users,
  Wallet,
} from "lucide-react";

// ---------------- helpers ----------------
const daysSince = (iso: string | null) =>
  iso
    ? Math.max(
        0,
        Math.round(
          (Date.parse(calendarToday() + "T00:00:00Z") -
            Date.parse(iso.slice(0, 10) + "T00:00:00Z")) /
            86_400_000,
        ),
      )
    : null;
const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1_000_000)
    return (a / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + "tr";
  if (a >= 1_000) return Math.round(a / 1e3) + "k";
  return String(a);
};
const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;
const RISK_TEXT = { high: "Cao", medium: "Vừa", low: "Thấp" } as const;
const store = {
  get<T>(k: string, f: T): T {
    try {
      const v = localStorage.getItem("pb:" + k);
      return v ? (JSON.parse(v) as T) : f;
    } catch {
      return f;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem("pb:" + k, JSON.stringify(v));
    } catch {
      /* private mode */
    }
  },
};

/** Balance after each entry (oldest first); voided entries are excluded by the caller. */
export function runningBalance(live: Entry[]) {
  const chrono = [...live].sort((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt),
  );
  const after = new Map<string, number>();
  const points: { date: string; balance: number }[] = [];
  let run = 0;
  for (const e of chrono) {
    run += increase(e.kind) ? e.amount : -e.amount;
    after.set(e.id, run);
    points.push({ date: e.occurredAt.slice(0, 10), balance: run });
  }
  return { after, points };
}

// ---------------- filters & sorts ----------------
type Filter = {
  key: string;
  label: string;
  test: (c: CustomerSummary) => boolean;
};
const waited = (c: CustomerSummary) => daysSince(c.oldestUnpaidAt) ?? 0;
const CUSTOMER_FILTERS: Filter[] = [
  { key: "all", label: "Tất cả", test: () => true },
  { key: "balance", label: "Còn chưa thu", test: (c) => c.balance > 0 },
  {
    key: "high",
    label: "Rủi ro cao",
    test: (c) => c.balance > 0 && c.risk.level === "high",
  },
  {
    key: "a0",
    label: "0–7 ngày",
    test: (c) => c.balance > 0 && waited(c) <= 7,
  },
  {
    key: "a1",
    label: "8–30 ngày",
    test: (c) => c.balance > 0 && waited(c) > 7 && waited(c) <= 30,
  },
  {
    key: "a2",
    label: "Trên 30 ngày",
    test: (c) => c.balance > 0 && waited(c) > 30,
  },
  { key: "paid", label: "Đã thanh toán đủ", test: (c) => c.balance === 0 },
];
const SUPPLIER_FILTERS: Filter[] = [
  { key: "all", label: "Tất cả", test: () => true },
  { key: "balance", label: "Còn cần trả", test: (c) => c.balance > 0 },
  { key: "paid", label: "Đã trả đủ", test: (c) => c.balance === 0 },
];
type Sort = {
  key: string;
  label: string;
  cmp: (a: CustomerSummary, b: CustomerSummary) => number;
};
const byName = (a: CustomerSummary, b: CustomerSummary) =>
  a.name.localeCompare(b.name, "vi");
const CUSTOMER_SORTS: Sort[] = [
  {
    key: "balance",
    label: "Chưa thu nhiều nhất",
    cmp: (a, b) => b.balance - a.balance,
  },
  {
    key: "oldest",
    label: "Chờ lâu nhất",
    cmp: (a, b) =>
      (a.oldestUnpaidAt ?? "9999").localeCompare(b.oldestUnpaidAt ?? "9999") ||
      b.balance - a.balance,
  },
  {
    key: "risk",
    label: "Rủi ro cao trước",
    cmp: (a, b) =>
      (b.balance > 0 ? b.risk.score : -1) - (a.balance > 0 ? a.risk.score : -1),
  },
  {
    key: "lastpay",
    label: "Lâu chưa trả tiền",
    cmp: (a, b) =>
      (b.balance > 0 ? 1 : 0) - (a.balance > 0 ? 1 : 0) ||
      (a.lastPaymentAt ?? "0000").localeCompare(b.lastPaymentAt ?? "0000"),
  },
  { key: "name", label: "Tên A → Z", cmp: byName },
];
const SUPPLIER_SORTS: Sort[] = [
  {
    key: "due",
    label: "Hạn gần nhất",
    cmp: (a, b) =>
      (a.nextDue?.dueDate ?? "9999").localeCompare(
        b.nextDue?.dueDate ?? "9999",
      ) || b.balance - a.balance,
  },
  {
    key: "balance",
    label: "Cần trả nhiều nhất",
    cmp: (a, b) => b.balance - a.balance,
  },
  {
    key: "next",
    label: "Kỳ tới lớn nhất",
    cmp: (a, b) => (b.nextDue?.amount ?? 0) - (a.nextDue?.amount ?? 0),
  },
  { key: "name", label: "Tên A → Z", cmp: byName },
];
const PAGE = 20;

// ---------------- page ----------------
export function PartyBook({
  role,
  initialId,
}: {
  role: PartyRole;
  initialId?: string;
}) {
  const actions = useLedgerActions();
  const supplier = role === "supplier";
  const filters = supplier ? SUPPLIER_FILTERS : CUSTOMER_FILTERS;
  const sorts = supplier ? SUPPLIER_SORTS : CUSTOMER_SORTS;
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [sortKey, setSortKey] = useState(() =>
    store.get("sort:" + role, sorts[0].key),
  );
  useEffect(() => store.set("sort:" + role, sortKey), [role, sortKey]);
  const [add, setAdd] = useState(false);
  const data = useLedgerLoad(
    useCallback(() => api.listCustomers({ role, q }), [role, q]),
  );
  const summary = useLedgerLoad(
    useCallback(async () => {
      const [reports, weekly, cash] = await Promise.all([
        api.getReports(),
        round3.weekly().catch(() => null),
        round3.cash().catch(() => null),
      ]);
      return { reports, weekly, cash };
    }, []),
  );

  const all = useMemo(() => data.data ?? [], [data.data]);
  const counts = Object.fromEntries(
    filters.map((f) => [f.key, all.filter(f.test).length]),
  );
  const activeFilter = filters.find((f) => f.key === filter) ?? filters[0];
  const sort = sorts.find((s) => s.key === sortKey) ?? sorts[0];
  const rows = [...all.filter(activeFilter.test)].sort(sort.cmp);
  const max = Math.max(1, ...rows.map((r) => r.balance));
  const sig = [filter, sortKey, q].join("|");
  const [paging, setPaging] = useState({ sig, n: PAGE });
  const limit = paging.sig === sig ? paging.n : PAGE;
  const selected = initialId ?? rows[0]?.id ?? all[0]?.id;
  const shownTotal = rows.reduce((s, r) => s + r.balance, 0);
  const fillers: Filler[] = supplier
    ? [
        {
          key: "dues",
          node: (
            <DueTimelinePanel
              schedule={summary.data?.reports.payableSchedule ?? []}
            />
          ),
        },
        {
          key: "offers",
          node: (
            <FinancialOffers
              cash={summary.data?.cash ?? undefined}
              monthly={undefined}
            />
          ),
        },
      ]
    : [
        { key: "promises", node: <UpcomingPromisesPanel /> },
        {
          key: "attention",
          node: <AttentionPanel weekly={summary.data?.weekly ?? null} />,
        },
      ];

  return (
    <div className={"v2 pb " + (supplier ? "pb-pay" : "pb-collect")}>
      <PageHead
        eyebrow={
          supplier
            ? "Sổ nhà cung cấp · cập nhật trực tiếp"
            : "Sổ khách hàng · cập nhật trực tiếp"
        }
        title={supplier ? "Nhà cung cấp" : "Sổ theo khách hàng"}
        subtitle={
          supplier
            ? "Chuẩn bị tiền trả theo từng kỳ hạn; kỳ sớm nhất được trừ trước."
            : "Ai đang giữ tiền của tiệm, giữ bao lâu và nên nhắc ai trước."
        }
        actions={
          actions.canWrite ? (
            <>
              <button type="button" onClick={() => setAdd(true)}>
                <Plus size={18} aria-hidden="true" />
                {supplier ? "Nhà cung cấp mới" : "Khách mới"}
              </button>
              <button
                type="button"
                className="primary"
                onClick={() =>
                  actions.openEntry(supplier ? "purchase" : "credit")
                }
              >
                <Plus size={18} aria-hidden="true" />
                {supplier ? "Nhập hàng chịu" : "Ghi bán chịu"}
              </button>
            </>
          ) : undefined
        }
      />

      {supplier ? (
        <SupplierTopV2 parties={all} summary={summary.data} />
      ) : (
        <CustomerTopV2
          parties={all}
          summary={summary.data}
          filter={filter}
          onFilter={setFilter}
        />
      )}

      <Block
        id={supplier ? "pb-s-list" : "pb-c-list"}
        title={supplier ? "Danh sách nhà cung cấp" : "Danh sách khách hàng"}
        desc={
          supplier
            ? "Tìm, lọc và sắp xếp; chọn một nhà cung cấp để xem chi tiết, lịch sử và ghi trả tiền."
            : "Tìm, lọc và sắp xếp; chọn một khách để xem chi tiết, nhắc hoặc ghi nhận tiền."
        }
      >
        <BalancedColumns
          className="pb-layout"
          leftClassName="pb-col"
          rightClassName="pb-col"
          fillers={fillers}
          left={
            <section className="card pb-master" aria-label="Danh sách">
              <div className="pb-controls">
                <label className="pb-search">
                  <Search size={18} aria-hidden="true" />
                  <input
                    data-search-parties
                    aria-label={supplier ? "Tìm nhà cung cấp" : "Tìm khách"}
                    value={q}
                    placeholder={
                      supplier ? "Tìm nhà cung cấp…" : "Tìm theo tên…"
                    }
                    onChange={(e) => setQ(e.target.value)}
                  />
                </label>
                <label className="pb-sort">
                  <span>Sắp xếp</span>
                  <select
                    value={sort.key}
                    onChange={(e) => setSortKey(e.target.value)}
                  >
                    {sorts.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="pb-chips" role="tablist" aria-label="Lọc">
                {filters.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === f.key}
                    onClick={() => setFilter(f.key)}
                  >
                    {f.label}{" "}
                    <span className="pb-count">{counts[f.key] ?? 0}</span>
                  </button>
                ))}
              </div>
              {data.error && (
                <p className="error" role="alert">
                  {data.error}
                </p>
              )}
              {!data.data && !data.error && (
                <p className="skeleton">Đang mở danh sách…</p>
              )}
              {data.data && rows.length > 0 && (
                <p className="pb-total">
                  {rows.length} {supplier ? "nhà cung cấp" : "khách"} ·{" "}
                  {supplier ? "cần trả" : "chưa thu"}{" "}
                  <b>{formatVnd(shownTotal)}</b>
                </p>
              )}
              {supplier ? (
                <SupplierSchedule
                  rows={rows.slice(0, limit)}
                  selected={selected}
                  max={max}
                />
              ) : (
                <div className="table-scroll">
                  <table
                    className="pb-table"
                    data-testid={supplier ? "supplier-table" : "customer-table"}
                  >
                    <thead>
                      <tr>
                        <th>{supplier ? "Nhà cung cấp" : "Khách"}</th>
                        <th className="num">
                          {supplier ? "Cần trả" : "Chưa thu"}
                        </th>
                        <th>{supplier ? "Hạn gần nhất" : "Chờ"}</th>
                        <th>{supplier ? "Kỳ tới" : "Rủi ro"}</th>
                        <th className="pb-act-col">
                          <span className="sr-only">Thao tác</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, limit).map((c) => (
                        <PartyRow
                          key={c.id}
                          c={c}
                          role={role}
                          max={max}
                          selected={selected === c.id}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {rows.length > limit && (
                <button
                  type="button"
                  className="pb-more"
                  onClick={() => setPaging({ sig, n: limit + PAGE })}
                >
                  Xem thêm {Math.min(PAGE, rows.length - limit)} (
                  {rows.length - limit} còn lại)
                </button>
              )}
              {data.data && !rows.length && (
                <div className="empty pb-empty">
                  <p>
                    {q
                      ? "Chưa tìm thấy tên phù hợp."
                      : all.length
                        ? "Không có ai khớp bộ lọc này."
                        : "Chưa có đối tác trong sổ này."}
                  </p>
                  {!all.length && (
                    <button onClick={() => setAdd(true)}>
                      Thêm {supplier ? "nhà cung cấp" : "khách hàng"}
                    </button>
                  )}
                </div>
              )}
            </section>
          }
          right={
            selected ? (
              <PartyDetail
                key={selected}
                id={selected}
                role={role}
                scrollOnLoad={!!initialId}
              />
            ) : (
              <section className="card empty">
                <h2>Chọn một {supplier ? "nhà cung cấp" : "khách hàng"}</h2>
                <p className="muted">Thông tin đối chiếu sẽ hiện tại đây.</p>
              </section>
            )
          }
        />
      </Block>
      {add && (
        <AddCustomerSheet
          role={role}
          onClose={() => setAdd(false)}
          onSaved={() => {
            ledgerChanged();
          }}
        />
      )}
    </div>
  );
}

function PartyRow({
  c,
  role,
  max,
  selected,
}: {
  c: CustomerSummary;
  role: PartyRole;
  max: number;
  selected: boolean;
}) {
  const supplier = role === "supplier";
  const router = useRouter();
  const waited = daysSince(c.oldestUnpaidAt);
  const due = c.nextDue ? dueDays(c.nextDue.dueDate) : null;
  return (
    <tr
      className={selected ? "selected" : ""}
      data-testid={`party-row-${c.id}`}
    >
      <td>
        <Link
          href={partyPath(role, c.id)}
          aria-current={selected ? "page" : undefined}
          className="pb-name"
        >
          <span
            className={"pb-avatar " + (supplier ? "pay" : "collect")}
            aria-hidden="true"
          >
            {initials(c.name)}
          </span>
          <span>
            <b>{c.name}</b>
            <small>
              {supplier
                ? (c.phone ?? (c.note || ""))
                : c.lastPaymentAt
                  ? `Trả gần nhất ${formatDay(c.lastPaymentAt)}`
                  : c.balance > 0
                    ? "Chưa trả lần nào"
                    : (c.phone ?? "")}
            </small>
            {supplier && c.nextDue && (
              <span
                className={
                  "pb-mobile-due pb-badge " +
                  (due! < 0 ? "od" : due! <= 7 ? "soon" : "")
                }
              >
                {dueLabel(c.nextDue.dueDate)}
              </span>
            )}
          </span>
        </Link>
      </td>
      <td className="num">
        {c.balance === 0 ? (
          <span className="pb-paid">
            {supplier ? "Đã trả đủ" : "Đã thanh toán đủ"}
          </span>
        ) : (
          <>
            <b>{formatVnd(c.balance)}</b>
            <span className="pb-bar" aria-hidden="true">
              <i
                className={supplier ? "pay" : "collect"}
                style={{ width: (c.balance / max) * 100 + "%" }}
              />
            </span>
          </>
        )}
      </td>
      <td>
        {supplier ? (
          c.nextDue ? (
            <span className="pb-stack">
              <span>{formatDay(c.nextDue.dueDate)}</span>
              <span
                className={
                  "pb-badge " + (due! < 0 ? "od" : due! <= 7 ? "soon" : "")
                }
              >
                {dueLabel(c.nextDue.dueDate)}
              </span>
            </span>
          ) : (
            <span className="pb-muted">—</span>
          )
        ) : waited !== null && c.balance > 0 ? (
          <span className="pb-stack">
            <span className={waited > 30 ? "pb-warn" : ""}>{waited} ngày</span>
            <small>từ {formatDay(c.oldestUnpaidAt!)}</small>
          </span>
        ) : (
          <span className="pb-muted">—</span>
        )}
      </td>
      <td>
        {supplier ? (
          c.nextDue ? (
            <b className="pb-num">{formatVnd(c.nextDue.amount)}</b>
          ) : (
            <span className="pb-muted">—</span>
          )
        ) : c.balance > 0 ? (
          <span
            className={"pb-risk " + c.risk.level}
            title={c.risk.explanation}
          >
            {RISK_TEXT[c.risk.level]}
            <i style={{ width: c.risk.score + "%" }} aria-hidden="true" />
          </span>
        ) : (
          <span className="pb-muted">—</span>
        )}
      </td>
      <td className="pb-act-col">
        {!supplier && c.balance > 0 && (
          <button
            type="button"
            className="pb-row-act"
            aria-label={`Nhắc ${c.name}`}
            onClick={() => router.push(`/customers/${c.id}/remind`)}
          >
            Nhắc
          </button>
        )}
      </td>
    </tr>
  );
}

type Summary = {
  reports: Reports;
  weekly: Weekly | null;
  cash: CashDrawer | null;
};

// ---------------- Khách hàng: đi thu tiền ----------------
// ---------------- Nhà cung cấp: chuẩn bị tiền trả ----------------
const mondayOf = (iso: string) =>
  shiftDay(iso, -((new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7));

/** Buckets for the next weeks; each due is "covered" while cumulative dues stay within cash. */
export function payPlan(
  schedule: PayableDue[],
  cash: number | null,
  today: string,
) {
  const monday = mondayOf(today);
  const cols = [
    {
      key: "od",
      label: "Quá hạn",
      from: "0000-00-00",
      to: shiftDay(today, -1),
    },
    ...Array.from({ length: 6 }, (_, i) => ({
      key: "w" + i,
      label:
        i === 0
          ? "Tuần này"
          : i === 1
            ? "Tuần sau"
            : formatDay(shiftDay(monday, i * 7)),
      from: i === 0 ? today : shiftDay(monday, i * 7),
      to: shiftDay(monday, i * 7 + 6),
    })),
    {
      key: "later",
      label: "Sau đó",
      from: shiftDay(monday, 42),
      to: "9999-12-31",
    },
  ].map((c) => ({ ...c, covered: 0, short: 0 }));
  let used = 0;
  let firstShort: string | null = null;
  for (const d of [...schedule].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  )) {
    const col = cols.find((c) => d.dueDate >= c.from && d.dueDate <= c.to);
    if (!col) continue;
    const room = cash === null ? d.amount : Math.max(0, cash - used);
    const ok = Math.min(room, d.amount);
    col.covered += ok;
    col.short += d.amount - ok;
    if (cash !== null && d.amount > ok && !firstShort) firstShort = d.dueDate;
    used += d.amount;
  }
  return { cols, firstShort };
}

function SupplierSchedule({
  rows,
  selected,
  max,
}: {
  rows: CustomerSummary[];
  selected: string | undefined;
  max: number;
}) {
  const { openEntry, canWrite } = useLedgerActions();
  const today = calendarToday();
  const sunday = shiftDay(mondayOf(today), 6);
  const nextSunday = shiftDay(sunday, 7);
  const groups = [
    { key: "od", label: "Quá hạn", test: (d: string) => d < today },
    {
      key: "week",
      label: "Trong tuần này",
      test: (d: string) => d >= today && d <= sunday,
    },
    {
      key: "next",
      label: "Tuần sau",
      test: (d: string) => d > sunday && d <= nextSunday,
    },
    { key: "later", label: "Sau đó", test: (d: string) => d > nextSunday },
  ];
  const dated = rows.filter((r) => r.nextDue && r.balance > 0);
  const rest = rows.filter((r) => !r.nextDue || r.balance === 0);
  const sections = [
    ...groups.map((g) => ({
      ...g,
      items: dated.filter((r) => g.test(r.nextDue!.dueDate)),
    })),
    { key: "none", label: "Chưa có hạn / đã trả đủ", items: rest },
  ].filter((g) => g.items.length);
  return (
    <div className="table-scroll">
      <table className="pb-table pb-sched" data-testid="supplier-table">
        <thead>
          <tr>
            <th>Nhà cung cấp</th>
            <th>Kỳ tới</th>
            <th className="num">Số tiền kỳ tới</th>
            <th className="pb-act-col">
              <span className="sr-only">Thao tác</span>
            </th>
          </tr>
        </thead>
        {sections.map((g) => (
          <tbody key={g.key} className={"pb-group " + g.key}>
            <tr className="pb-group-head">
              <th colSpan={4} scope="rowgroup">
                <span>
                  {g.label} <small>{g.items.length}</small>
                </span>
                {g.key !== "none" && (
                  <b>
                    {formatVnd(
                      g.items.reduce((s, r) => s + (r.nextDue?.amount ?? 0), 0),
                    )}
                  </b>
                )}
              </th>
            </tr>
            {g.items.map((c) => {
              const due = c.nextDue ? dueDays(c.nextDue.dueDate) : null;
              return (
                <tr
                  key={c.id}
                  className={selected === c.id ? "selected" : ""}
                  data-testid={`party-row-${c.id}`}
                >
                  <td>
                    <Link
                      href={partyPath("supplier", c.id)}
                      aria-current={selected === c.id ? "page" : undefined}
                      className="pb-name"
                    >
                      <span className="pb-avatar pay" aria-hidden="true">
                        {initials(c.name)}
                      </span>
                      <span>
                        <b>{c.name}</b>
                        <small>
                          {c.balance > 0
                            ? `Tổng cần trả ${formatVnd(c.balance)}`
                            : "Đã trả đủ"}
                        </small>
                        <span className="pb-bar" aria-hidden="true">
                          <i
                            className="pay"
                            style={{ width: (c.balance / max) * 100 + "%" }}
                          />
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td>
                    {c.nextDue ? (
                      <span className="pb-stack">
                        <span>{formatDay(c.nextDue.dueDate)}</span>
                        <span
                          className={
                            "pb-badge " +
                            (due! < 0 ? "od" : due! <= 7 ? "soon" : "")
                          }
                        >
                          {dueLabel(c.nextDue.dueDate)}
                        </span>
                      </span>
                    ) : (
                      <span className="pb-muted">—</span>
                    )}
                  </td>
                  <td className="num">
                    {c.nextDue ? (
                      <b>{formatVnd(c.nextDue.amount)}</b>
                    ) : (
                      <span className="pb-muted">—</span>
                    )}
                  </td>
                  <td className="pb-act-col">
                    {canWrite && c.balance > 0 && (
                      <button
                        type="button"
                        className="pb-row-act"
                        onClick={() => openEntry("payout", c.id)}
                      >
                        Đã trả
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

// ---------------- detail ----------------
type LedgerFilter = "all" | "up" | "down";

function PartyDetail({
  id,
  role,
  scrollOnLoad,
}: {
  id: string;
  role: PartyRole;
  scrollOnLoad: boolean;
}) {
  const supplier = role === "supplier";
  const { openEntry, notify, canWrite } = useLedgerActions();
  const [voided, setVoided] = useState<Entry>();
  const [promise, setPromise] = useState(false);
  const [share, setShare] = useState(false);
  const [localReminder, setLocalReminder] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("all");
  const ref = useRef<HTMLElement>(null);
  const scrolled = useRef(false);
  const load = useLedgerLoad(
    useCallback(async () => {
      const [detail, report] = await Promise.all([
        api.getCustomer(id),
        supplier ? api.getReports() : Promise.resolve(null),
      ]);
      return {
        ...detail,
        schedule:
          report?.payableSchedule.filter((d) => d.supplierId === id) ?? [],
      };
    }, [id, supplier]),
  );
  useEffect(() => {
    if (
      !scrolled.current &&
      scrollOnLoad &&
      load.data &&
      window.innerWidth <= 840
    ) {
      scrolled.current = true;
      ref.current?.scrollIntoView({ behavior: "instant", block: "start" });
    }
  }, [scrollOnLoad, load.data]);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(`modebt:payable-reminder:${id}`);
      if (stored) queueMicrotask(() => setLocalReminder(stored === "1"));
    } catch {}
  }, [id]);
  if (load.error)
    return (
      <p className="error" role="alert">
        {load.error}
      </p>
    );
  if (!load.data)
    return (
      <section className="card pb-detail-skel" aria-busy="true">
        <p className="skeleton">Đang đối chiếu sổ…</p>
      </section>
    );
  const { customer: c, entries, promises, schedule } = load.data;
  if (c.role !== role)
    return <p className="error">Đối tác không thuộc sổ này.</p>;

  const live = entries.filter((e) => !e.voidedAt);
  const totalUp = live
    .filter((e) => increase(e.kind))
    .reduce((s, e) => s + e.amount, 0);
  const totalDown = live
    .filter((e) => !increase(e.kind))
    .reduce((s, e) => s + e.amount, 0);
  const kept = promises.filter((p) => p.status === "kept").length;
  const missed = promises.filter((p) => p.status === "missed").length;
  const lastPayAt =
    live
      .filter((e) => !increase(e.kind))
      .map((e) => e.occurredAt)
      .sort()
      .at(-1) ?? c.lastPaymentAt;
  const lastPay = daysSince(lastPayAt);

  // Running balance, oldest first, voided entries skipped.
  const { after, points } = runningBalance(live);
  const ledger = entries.filter(
    (e) =>
      ledgerFilter === "all" ||
      (ledgerFilter === "up" ? increase(e.kind) : !increase(e.kind)),
  );

  const stats = supplier
    ? [
        ["Tổng nhập chịu", formatVnd(totalUp)],
        ["Đã trả", formatVnd(totalDown)],
        ["Số kỳ chưa trả", String(schedule.length)],
        [
          "Trả gần nhất",
          lastPay === null
            ? "Chưa có"
            : lastPay === 0
              ? "Hôm nay"
              : `${lastPay} ngày trước`,
        ],
      ]
    : [
        ["Tổng mua chịu", formatVnd(totalUp)],
        [
          "Đã thanh toán",
          `${formatVnd(totalDown)} · ${pct(totalDown, totalUp)}%`,
        ],
        ["Lời hẹn", promises.length ? `Giữ ${kept} · Lỡ ${missed}` : "Chưa có"],
        [
          "Trả gần nhất",
          lastPay === null
            ? "Chưa có"
            : lastPay === 0
              ? "Hôm nay"
              : `${lastPay} ngày trước`,
        ],
      ];

  return (
    <section
      className="pb-detail party-detail"
      ref={ref}
      data-testid="party-detail"
    >
      <div className="card pb-hero">
        <div className="pb-hero-top">
          <span
            className={"pb-avatar lg " + (supplier ? "pay" : "collect")}
            aria-hidden="true"
          >
            {initials(c.name)}
          </span>
          <div className="pb-hero-id">
            <h2>{c.name}</h2>
            <p>
              {[c.phone, supplier ? "Nhà cung cấp" : "Khách hàng"]
                .filter(Boolean)
                .join(" · ")}
              {!supplier && c.balance > 0 && (
                <span className={"pb-risk-pill " + c.risk.level}>
                  Rủi ro {RISK_TEXT[c.risk.level].toLowerCase()}
                </span>
              )}
            </p>
          </div>
          <div className="pb-hero-amount">
            <span>{supplier ? "Cần trả" : "Chưa thu"}</span>
            <strong
              data-testid="party-balance"
              className={supplier ? "pay" : "collect"}
            >
              {formatVnd(c.balance)}
            </strong>
          </div>
        </div>
        {!supplier && c.risk.level !== "low" && c.balance > 0 && (
          <p className="pb-explain">{c.risk.explanation}</p>
        )}
        <dl className="pb-stats">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {points.length > 1 && (
          <BalanceSpark points={points} supplier={supplier} />
        )}
        {supplier && schedule.length > 0 && (
          <div className="due-boxes pb-dues">
            {schedule.map((d) => (
              <div
                className={`due-box ${dueDays(d.dueDate) < 0 ? "od" : dueDays(d.dueDate) <= 7 ? "soon" : ""}`}
                key={d.dueDate}
              >
                <span>
                  Đến hạn {formatDay(d.dueDate)} ·{" "}
                  {dueLabel(d.dueDate).toLowerCase()}
                </span>
                <strong>{formatVnd(d.amount)}</strong>
              </div>
            ))}
          </div>
        )}
        <div
          className="pb-actions"
          style={{ display: canWrite ? undefined : "none" }}
        >
          {supplier ? (
            <>
              <button
                className="primary"
                onClick={() => openEntry("payout", id)}
              >
                Ghi đã trả
              </button>
              <button onClick={() => openEntry("purchase", id)}>
                Nhập hàng chịu
              </button>
              <button
                onClick={() => {
                  const value = !localReminder;
                  setLocalReminder(value);
                  setPayableReminder(id, value);
                }}
              >
                {localReminder ? "Đã bật nhắc trước hạn" : "Đặt nhắc trước hạn"}
              </button>
            </>
          ) : (
            <>
              <button
                className="primary pb-paid-btn"
                onClick={() => openEntry("payment", id)}
              >
                Nhận tiền
              </button>
              <button onClick={() => openEntry("credit", id)}>Ghi sổ</button>
              <Link className="button" href={`/customers/${id}/remind`}>
                Nhắc thanh toán
              </Link>
              <button onClick={() => setPromise(true)}>Hẹn thanh toán</button>
              <button onClick={() => setShare(!share)}>Link xem sổ</button>
            </>
          )}
        </div>
        {supplier && (
          <p className="pb-muted pb-note">
            {localReminder
              ? "Đã bật nhắc trong sổ này trước hạn 2 ngày."
              : "Modebt nhắc bạn trước hạn 2 ngày khi mở sổ."}{" "}
            Không gửi tin cho nhà cung cấp.
          </p>
        )}
        {!supplier && share && <ShareLinkButton id={id} />}
      </div>

      {!supplier && promises.length > 0 && <PromiseList promises={promises} />}

      <section className="card pb-ledger">
        <header className="pb-ledger-head">
          <div>
            <h3>
              {supplier ? "Đối chiếu theo lô hàng" : `Đối chiếu sổ ${c.name}`}
            </h3>
            {!supplier && <LastReminderNote id={id} />}
          </div>
          <div className="pb-seg" role="group" aria-label="Lọc giao dịch">
            {(
              [
                ["all", "Tất cả"],
                ["up", supplier ? "Nhập hàng" : "Mua chịu"],
                ["down", supplier ? "Đã trả" : "Thanh toán"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={ledgerFilter === k}
                onClick={() => setLedgerFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </header>
        {supplier && schedule[0] && (
          <p className="pb-notice">
            Cần chuẩn bị <b>{formatVnd(schedule[0].amount)}</b> trước ngày{" "}
            {formatDay(schedule[0].dueDate)} cho kỳ gần nhất. Các khoản đã trả
            được trừ vào kỳ hạn sớm nhất trước.
          </p>
        )}
        {!entries.length ? (
          <p className="pb-muted">
            Chưa có giao dịch. Ghi khoản đầu tiên để bắt đầu đối chiếu.
          </p>
        ) : (
          <div className="pb-ledger-table" role="table" aria-label="Giao dịch">
            <div className="pb-lrow head" role="row">
              <span role="columnheader">Ngày</span>
              <span role="columnheader">Nội dung</span>
              <span role="columnheader" className="num">
                Số tiền
              </span>
              <span role="columnheader" className="num pb-run">
                Số dư sau
              </span>
            </div>
            {ledger.map((e) => {
              const up = increase(e.kind);
              return (
                <button
                  key={e.id}
                  type="button"
                  role="row"
                  className={
                    "pb-lrow entry-line" + (e.voidedAt ? " voided" : "")
                  }
                  disabled={!!e.voidedAt}
                  title={
                    e.voidedAt ? undefined : "Bấm để sửa hoặc hủy khoản này"
                  }
                  onClick={() => setVoided(e)}
                >
                  <span role="cell" className="pb-date">
                    {formatDay(e.occurredAt)}
                  </span>
                  <span role="cell" className="pb-desc">
                    <b>{labels[e.kind]}</b>
                    <small>
                      {e.voidedAt
                        ? `Đã hủy: ${e.voidReason}`
                        : [
                            e.note,
                            e.items.length ? `${e.items.length} món` : null,
                            e.dueDate ? `hạn ${formatDay(e.dueDate)}` : null,
                            e.source === "voice"
                              ? "ghi bằng giọng nói"
                              : e.source === "scan"
                                ? "từ ảnh"
                                : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                    </small>
                  </span>
                  <span
                    role="cell"
                    className={
                      "num pb-amt " +
                      (e.voidedAt
                        ? ""
                        : up
                          ? supplier
                            ? "pay"
                            : "up"
                          : "down")
                    }
                  >
                    {up ? "+" : "−"}
                    {formatVnd(e.amount)}
                  </span>
                  <span role="cell" className="num pb-run">
                    {e.voidedAt ? "—" : formatVnd(after.get(e.id) ?? 0)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
      {voided && (
        <VoidSheet
          entry={voided}
          onClose={() => setVoided(undefined)}
          onSaved={(replacement) => {
            if (replacement) notify(replacement, c.name);
            ledgerChanged();
          }}
        />
      )}
      {promise && (
        <PromiseSheet
          id={id}
          balance={c.balance}
          onClose={() => setPromise(false)}
          onSaved={ledgerChanged}
        />
      )}
    </section>
  );
}

function PromiseList({ promises }: { promises: Promise_[] }) {
  const sorted = [...promises].sort((a, b) =>
    b.dueDate.localeCompare(a.dueDate),
  );
  const [all, setAll] = useState(false);
  const shown = all ? sorted : sorted.slice(0, 4);
  return (
    <section className="card pb-promises">
      <header className="pb-ledger-head">
        <h3>Lời hẹn thanh toán</h3>
        <span className="pb-muted">
          {promises.filter((p) => p.status === "open").length} đang mở
        </span>
      </header>
      <ul>
        {shown.map((p) => {
          const d = dueDays(p.dueDate);
          const st =
            p.status === "kept"
              ? ["kept", "Đã giữ hẹn"]
              : p.status === "missed"
                ? ["missed", "Lỡ hẹn"]
                : d < 0
                  ? ["missed", "Quá hẹn"]
                  : ["open", dueLabel(p.dueDate)];
          return (
            <li key={p.id}>
              <span className="pb-date">{formatDay(p.dueDate)}</span>
              <span className={"pb-badge " + st[0]}>{st[1]}</span>
              <b className="num">{formatVnd(p.amount)}</b>
            </li>
          );
        })}
      </ul>
      {sorted.length > 4 && (
        <button type="button" className="pb-link" onClick={() => setAll(!all)}>
          {all ? "Thu gọn" : `Xem cả ${sorted.length} lời hẹn`}
        </button>
      )}
    </section>
  );
}

function BalanceSpark({
  points,
  supplier,
}: {
  points: { date: string; balance: number }[];
  supplier: boolean;
}) {
  const W = 600;
  const H = 64;
  const max = Math.max(1, ...points.map((p) => p.balance));
  const min = Math.min(0, ...points.map((p) => p.balance));
  const t0 = Date.parse(points[0].date);
  const t1 = Math.max(t0 + 1, Date.parse(points.at(-1)!.date));
  const x = (d: string) => ((Date.parse(d) - t0) / (t1 - t0)) * W;
  const y = (v: number) => H - 4 - ((v - min) / (max - min)) * (H - 8);
  // step line: balance holds until the next entry
  let d = `M0,${y(0)}`;
  for (const p of points)
    d += `H${x(p.date).toFixed(1)}V${y(p.balance).toFixed(1)}`;
  d += `H${W}`;
  const peak = points.reduce(
    (m, p) => (p.balance > m.balance ? p : m),
    points[0],
  );
  return (
    <figure className="pb-spark">
      <figcaption>
        <span>Số dư theo thời gian</span>
        <span>
          Cao nhất <b>{compact(peak.balance)}</b> ngày {formatDay(peak.date)}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Biểu đồ số dư theo thời gian"
      >
        <path
          d={d + `V${H}H0Z`}
          className={"area " + (supplier ? "pay" : "collect")}
        />
        <path
          d={d}
          className={"line " + (supplier ? "pay" : "collect")}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="pb-spark-axis">
        <span>{formatDay(points[0].date)}</span>
        <span>Hôm nay</span>
      </div>
    </figure>
  );
}

// ================= v2 tops =================
const AGING_C = ["#f0a3c9", "#d82d8b", "#7a0049"];
const RISK_C = { high: "#b42318", medium: "#d97706", low: "#15803d" } as const;

function CustomerTopV2({
  parties,
  summary,
  filter,
  onFilter,
}: {
  parties: CustomerSummary[];
  summary: Summary | undefined;
  filter: string;
  onFilter: (f: string) => void;
}) {
  const { openEntry, canWrite } = useLedgerActions();
  const r = summary?.reports;
  const w = summary?.weekly;
  const open = parties.filter((p) => p.balance > 0);
  const high = open.filter((p) => p.risk.level === "high");
  const sumOf = (xs: CustomerSummary[]) =>
    xs.reduce((s, x) => s + x.balance, 0);
  const ratio = w && w.newCredit > 0 ? pct(w.collected, w.newCredit) : null;
  const toggle = (k: string) => onFilter(filter === k ? "all" : k);
  const focus = (r?.collectFirst ?? [])
    .filter((c) => c.balance > 0)
    .slice(0, 3);
  const risk = (["high", "medium", "low"] as const).map((k) => ({
    k,
    value: sumOf(open.filter((p) => p.risk.level === k)),
    n: open.filter((p) => p.risk.level === k).length,
  }));
  return (
    <>
      <Block
        id="pb-c-overview"
        title="Tổng quan"
        desc="Tiền khách đang giữ, mức rủi ro và kết quả thu tuần này. Bấm một ô để lọc danh sách bên dưới."
      >
        <div className="v2-kpis">
          <Kpi
            icon={Wallet}
            label="Tổng chưa thu"
            value={r ? formatVnd(r.totalOutstanding) : "…"}
            chip={`${open.length} khách`}
            onClick={() => toggle("balance")}
            pressed={filter === "balance"}
            viz={
              r ? (
                <SplitBar
                  parts={[
                    { value: r.aging.d0_7, color: AGING_C[0] },
                    { value: r.aging.d8_30, color: AGING_C[1] },
                    { value: r.aging.d31plus, color: AGING_C[2] },
                  ]}
                />
              ) : undefined
            }
          />
          <Kpi
            icon={ShieldAlert}
            label="Rủi ro cao"
            value={formatVnd(sumOf(high))}
            chip={`${high.length} khách`}
            tone={high.length ? "warn" : "neutral"}
            onClick={() => toggle("high")}
            pressed={filter === "high"}
            viz={
              <SplitBar
                parts={[
                  { value: sumOf(high), color: RISK_C.high },
                  { value: sumOf(open) - sumOf(high), color: "#e2e8f0" },
                ]}
              />
            }
          />
          <Kpi
            icon={Clock}
            label="Chờ trên 30 ngày"
            value={r ? formatVnd(r.aging.d31plus) : "…"}
            chip={
              r
                ? `${pct(r.aging.d31plus, r.totalOutstanding)}% tổng`
                : undefined
            }
            tone="warn"
            onClick={() => toggle("a2")}
            pressed={filter === "a2"}
          />
          <Kpi
            icon={HandCoins}
            label="Đã thu tuần này"
            value={w ? formatVnd(w.collected) : "—"}
            chip={
              ratio === null
                ? undefined
                : `${ratio >= 100 ? "▲" : "▼"} ${ratio}% bán chịu`
            }
            tone={ratio === null ? "neutral" : ratio >= 100 ? "up" : "down"}
            viz={
              w ? (
                <SplitBar
                  parts={[
                    { value: w.collected, color: "#15803d" },
                    { value: w.newCredit, color: "#cbd5e1" },
                  ]}
                />
              ) : undefined
            }
          />
          <Kpi
            icon={ShoppingBag}
            label="Bán chịu mới tuần này"
            value={w ? formatVnd(w.newCredit) : "—"}
            chip={
              w
                ? `${formatDay(w.weekStart)}–${formatDay(w.weekEnd)}`
                : undefined
            }
          />
          <Kpi
            icon={CheckCircle2}
            label="Đã thanh toán đủ"
            value={String(parties.filter((p) => p.balance === 0).length)}
            unit="khách"
            tone="up"
            onClick={() => toggle("paid")}
            pressed={filter === "paid"}
          />
        </div>
      </Block>
      <Block
        id="pb-c-focus"
        title="Cần ưu tiên"
        desc="Ai nên nhắc trước, tiền chưa thu đã nằm bao lâu và chia theo mức rủi ro."
      >
        <div className="v2-grid">
          <div className="v2-span-6">
            <Panel
              icon={ListOrdered}
              title="Ưu tiên nhắc hôm nay"
              subtitle="Xếp theo mức rủi ro và số tiền"
              right={
                <button
                  type="button"
                  className="v2-link v2-linkbtn"
                  onClick={() => onFilter("high")}
                >
                  Tất cả rủi ro cao
                </button>
              }
            >
              {!focus.length && (
                <p className="v2-note">Chưa có khách cần nhắc.</p>
              )}
              <ol className="v2-focus">
                {focus.map((c, i) => (
                  <li key={c.id}>
                    <span className="v2-focus-rank">{i + 1}</span>
                    <Link
                      href={partyPath("customer", c.id)}
                      className="v2-focus-name"
                    >
                      <b>{c.name}</b>
                      <small>{contactReason(c)}</small>
                    </Link>
                    <b className="v2-focus-amt">{formatVnd(c.balance)}</b>
                    <span className="v2-focus-act">
                      <Link
                        className="button"
                        href={`/customers/${c.id}/remind`}
                      >
                        Nhắc
                      </Link>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openEntry("payment", c.id)}
                        >
                          Nhận tiền
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>
          <div className="v2-span-6 v2-col-stack">
            <Panel
              icon={PieChart}
              title="Tiền chưa thu nằm bao lâu"
              subtitle="Bấm ô “Chờ trên 30 ngày” để lọc"
            >
              <Donut
                slices={[
                  {
                    label: "0–7 ngày",
                    value: r?.aging.d0_7 ?? 0,
                    color: AGING_C[0],
                  },
                  {
                    label: "8–30 ngày",
                    value: r?.aging.d8_30 ?? 0,
                    color: AGING_C[1],
                  },
                  {
                    label: "Trên 30 ngày",
                    value: r?.aging.d31plus ?? 0,
                    color: AGING_C[2],
                  },
                ]}
                centerValue={r ? compact(r.totalOutstanding) : "…"}
                centerLabel="chưa thu"
                size={132}
              />
            </Panel>
            <Panel
              icon={AlertTriangle}
              title="Theo mức rủi ro"
              subtitle="Số tiền chưa thu chia theo mức lưu ý"
            >
              <Donut
                slices={risk.map((x) => ({
                  label: `Rủi ro ${RISK_TEXT[x.k].toLowerCase()} · ${x.n} khách`,
                  value: x.value,
                  color: RISK_C[x.k],
                }))}
                centerValue={`${high.length}`}
                centerLabel="khách rủi ro cao"
                size={132}
              />
            </Panel>
          </div>
        </div>
      </Block>
    </>
  );
}

function SupplierTopV2({
  parties,
  summary,
}: {
  parties: CustomerSummary[];
  summary: Summary | undefined;
}) {
  const r = summary?.reports;
  const cash = summary?.cash;
  const w = summary?.weekly;
  const known = !!cash?.updatedAt;
  const today = calendarToday();
  const { cols, firstShort } = payPlan(
    r?.payableSchedule ?? [],
    known ? cash!.total : null,
    today,
  );
  const max = Math.max(1, ...cols.map((c) => c.covered + c.short));
  const open = parties
    .filter((p) => p.balance > 0)
    .sort((a, b) => b.balance - a.balance);
  const overdueN = parties.filter(
    (p) => p.nextDue && dueDays(p.nextDue.dueDate) < 0,
  ).length;
  const top = open.slice(0, 4);
  const rest = open.slice(4).reduce((s, p) => s + p.balance, 0);
  const PAL = ["#1e3a8a", "#1d4ed8", "#3b82f6", "#93c5fd", "#e2e8f0"];
  const short = known ? Math.max(0, (r?.totalPayable ?? 0) - cash!.total) : 0;
  return (
    <>
      <Block
        id="pb-s-overview"
        title="Tổng quan"
        desc="Tổng phải trả, các kỳ sắp đến hạn và tiền đang có để trả."
      >
        <div className="v2-kpis">
          <Kpi
            icon={Truck}
            label="Tổng cần trả"
            value={r ? formatVnd(r.totalPayable) : "…"}
            chip={`${open.length} NCC`}
          />
          <Kpi
            icon={AlertTriangle}
            label="Quá hạn"
            value={r ? formatVnd(r.overduePay) : "…"}
            chip={`${overdueN} NCC`}
            tone={r && r.overduePay > 0 ? "warn" : "neutral"}
          />
          <Kpi
            icon={CalendarClock}
            label="Đến hạn 7 ngày tới"
            value={r ? formatVnd(r.dueWithin7Days) : "…"}
            chip={
              r ? `${pct(r.dueWithin7Days, r.totalPayable)}% tổng` : undefined
            }
          />
          <Kpi
            icon={Wallet}
            label="Tiền đang có"
            value={known ? formatVnd(cash!.total) : "Chưa nhập"}
            chip={
              !known
                ? "Cập nhật"
                : short
                  ? `Thiếu ${compact(short)}`
                  : "Đủ trả hết"
            }
            tone={!known ? "neutral" : short ? "down" : "up"}
            href="/reports#dong-tien"
          />
          <Kpi
            icon={HandCoins}
            label="Đã trả tuần này"
            value={w ? formatVnd(w.paidSuppliers) : "—"}
            chip={
              w
                ? `${formatDay(w.weekStart)}–${formatDay(w.weekEnd)}`
                : undefined
            }
          />
          <Kpi
            icon={Users}
            label="NCC đã trả đủ"
            value={String(parties.filter((p) => p.balance === 0).length)}
            unit="NCC"
            tone="up"
          />
        </div>
      </Block>
      <Block
        id="pb-s-focus"
        title="Kế hoạch trả tiền"
        desc="Tuần nào phải trả bao nhiêu, tiền đang có đủ đến kỳ nào và phải trả theo từng nhà cung cấp."
      >
        <div className="v2-grid">
          <div className="v2-span-8">
            <Panel
              icon={CalendarClock}
              title="Lịch trả theo tuần"
              subtitle={
                !known
                  ? "Nhập tiền đang có ở Báo cáo để biết tuần nào thiếu tiền"
                  : firstShort
                    ? `Tiền đang có đủ trả các kỳ trước ${formatDay(firstShort)}; phần sọc đỏ là phần cần thêm`
                    : "Tiền đang có đủ trả toàn bộ các kỳ đã hẹn"
              }
              right={
                known ? (
                  <span className="v2-key">
                    <span>
                      <i style={{ background: "#1d4ed8" }} /> Đủ tiền
                    </span>
                    <span>
                      <i className="pb-short-key" /> Cần thêm
                    </span>
                  </span>
                ) : undefined
              }
            >
              <div className="pb-weeks" role="list">
                {cols.map((c) => {
                  const t = c.covered + c.short;
                  return (
                    <div
                      key={c.key}
                      role="listitem"
                      className={"pb-week " + c.key}
                      aria-label={`${c.label}: ${formatVnd(t)}${c.short ? `, thiếu ${formatVnd(c.short)}` : ""}`}
                    >
                      <span className="pb-week-val">
                        {t ? compact(t) : "—"}
                      </span>
                      <span className="pb-week-track">
                        {c.short > 0 && (
                          <i
                            className="short"
                            style={{ height: (c.short / max) * 100 + "%" }}
                          />
                        )}
                        {c.covered > 0 && (
                          <i
                            className="ok"
                            style={{ height: (c.covered / max) * 100 + "%" }}
                          />
                        )}
                      </span>
                      <span className="pb-week-label">{c.label}</span>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </div>
          <div className="v2-span-4">
            <Panel
              icon={PieChart}
              title="Cần trả theo nhà cung cấp"
              subtitle="4 nhà cung cấp lớn nhất và phần còn lại"
            >
              <Donut
                slices={[
                  ...top.map((p, i) => ({
                    label: p.name,
                    value: p.balance,
                    color: PAL[i],
                  })),
                  ...(rest
                    ? [
                        {
                          label: `${open.length - 4} NCC khác`,
                          value: rest,
                          color: PAL[4],
                        },
                      ]
                    : []),
                ]}
                centerValue={r ? compact(r.totalPayable) : "…"}
                centerLabel="cần trả"
                size={132}
              />
            </Panel>
          </div>
        </div>
      </Block>
    </>
  );
}

// ================= gap fillers =================
function dayLabel(iso: string) {
  const d = dueDays(iso);
  return d < 0
    ? `Quá ${-d} ngày`
    : d === 0
      ? "Hôm nay"
      : d === 1
        ? "Ngày mai"
        : `Còn ${d} ngày`;
}

function UpcomingPromisesPanel() {
  const today = calendarToday();
  const cal = useLedgerLoad(
    useCallback(() => api.getCalendar(today, shiftDay(today, 13)), [today]),
  );
  const data = cal.data as CalendarResponse | undefined;
  const overdue = (data?.overdue ?? [])
    .filter((e) => e.kind === "collect")
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);
  const next = (data?.events ?? [])
    .filter((e) => e.kind === "collect")
    .slice(0, 8);
  const total = next.reduce((s, e) => s + e.amount, 0);
  return (
    <Panel
      icon={CalendarClock}
      title="Lời hẹn sắp tới"
      subtitle={
        data
          ? next.length
            ? `14 ngày tới khách hẹn trả ${formatVnd(total)}`
            : "Chưa có lời hẹn nào trong 14 ngày tới"
          : "Đang tải…"
      }
      flush
    >
      <ul className="v2-agenda">
        {overdue.map((e) => (
          <li key={e.id} className="od">
            <span className="v2-badge danger">{dayLabel(e.date)}</span>
            <Link href={partyPath("customer", e.partyId)}>{e.partyName}</Link>
            <b>{formatVnd(e.amount)}</b>
          </li>
        ))}
        {next.map((e) => (
          <li key={e.id}>
            <span
              className={"v2-badge " + (e.status === "today" ? "warn" : "")}
            >
              {formatDay(e.date)} · {dayLabel(e.date)}
            </span>
            <Link href={partyPath("customer", e.partyId)}>{e.partyName}</Link>
            <b>{formatVnd(e.amount)}</b>
          </li>
        ))}
        {data && !overdue.length && !next.length && (
          <li className="empty">
            Ghi lời hẹn khi khách hứa ngày trả để Modebt nhắc đúng lúc.
          </li>
        )}
      </ul>
    </Panel>
  );
}

function AttentionPanel({ weekly }: { weekly: Weekly | null }) {
  if (!weekly) return null;
  const items = weekly.attention.slice(0, 5);
  return (
    <Panel
      icon={AlertTriangle}
      title="Cần chú ý tuần này"
      subtitle={`${formatDay(weekly.weekStart)} – ${formatDay(weekly.weekEnd)} · thu ${formatVnd(weekly.collected)}, bán chịu mới ${formatVnd(weekly.newCredit)}`}
      flush
    >
      <ul className="v2-agenda">
        {items.map((a) => (
          <li key={a.customerId + a.text}>
            <span className="v2-badge warn">Lưu ý</span>
            <Link href={partyPath("customer", a.customerId)}>
              {a.name}
              <small>{a.text}</small>
            </Link>
          </li>
        ))}
        {!items.length && (
          <li className="empty">
            Tuần này chưa có khách nào cần chú ý đặc biệt.
          </li>
        )}
      </ul>
    </Panel>
  );
}

function DueTimelinePanel({ schedule }: { schedule: PayableDue[] }) {
  const rows = [...schedule]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 8);
  const total = schedule.reduce((s, d) => s + d.amount, 0);
  return (
    <Panel
      icon={CalendarClock}
      title="Các kỳ trả sắp tới"
      subtitle={
        rows.length
          ? `${schedule.length} kỳ chưa trả · tổng ${formatVnd(total)}`
          : "Không còn kỳ trả nào"
      }
      flush
    >
      <ul className="v2-agenda">
        {rows.map((d) => {
          const n = dueDays(d.dueDate);
          return (
            <li key={d.supplierId + d.dueDate} className={n < 0 ? "od" : ""}>
              <span
                className={
                  "v2-badge " + (n < 0 ? "danger" : n <= 3 ? "warn" : "")
                }
              >
                {formatDay(d.dueDate)} · {dayLabel(d.dueDate)}
              </span>
              <Link href={partyPath("supplier", d.supplierId)}>
                {d.supplierName}
              </Link>
              <b>{formatVnd(d.amount)}</b>
            </li>
          );
        })}
        {!rows.length && <li className="empty">Đã trả hết các kỳ đã hẹn.</li>}
      </ul>
    </Panel>
  );
}
