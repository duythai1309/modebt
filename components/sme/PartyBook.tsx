"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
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
import { PromiseSheet } from "@/components/customer/PromiseSheet";
import { ShareLinkButton } from "@/components/customer/ShareLinkButton";
import { VoidSheet } from "@/components/customer/VoidSheet";
import { AddCustomerSheet } from "@/components/home/AddCustomerSheet";
import { Block } from "./ui/Block";
import { useSlotBalance } from "./ui/useSlotBalance";
import "./money.css";
import "./party.css";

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

  // Dữ liệu card "Hẹn thu sắp tới" tải ở đây (không trong card) vì card có thể
  // đổi cột (portal → remount); tải trong card thì mỗi lần đổi cột lại rỗng
  // rồi đầy, làm bố cục lật qua lại.
  const today = calendarToday();
  const upcomingCal = useLedgerLoad(
    useCallback(
      () =>
        supplier
          ? Promise.resolve(undefined)
          : api.getCalendar(today, shiftDay(today, 13)),
      [supplier, today],
    ),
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
  // Chọn dòng tại chỗ (không điều hướng route mới) để trang không dựng lại từ
  // đầu và giật; URL vẫn đổi theo để Back / chia sẻ link hoạt động.
  const [picked, setPicked] = useState<{ from?: string; id?: string }>({
    from: initialId,
    id: initialId,
  });
  if (picked.from !== initialId) setPicked({ from: initialId, id: initialId });
  const [pickedByClick, setPickedByClick] = useState(false);
  useEffect(() => {
    const base = supplier ? "/suppliers" : "/customers";
    const onPop = () => {
      const m = window.location.pathname.match(/^\/(customers|suppliers)\/([^/]+)$/);
      if (window.location.pathname === base) setPicked((p) => ({ ...p, id: undefined }));
      else if (m && "/" + m[1] === base) setPicked((p) => ({ ...p, id: m[2] }));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [supplier]);
  const onListClick = (ev: React.MouseEvent) => {
    if (ev.button !== 0) return;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const a = (ev.target as Element).closest<HTMLAnchorElement>("a.pb-name");
    const row = a?.closest<HTMLElement>('[data-testid^="party-row-"]');
    if (!a || !row) return;
    // Chặn ở pha capture để Link không điều hướng sang route mới.
    ev.preventDefault();
    ev.stopPropagation();
    const id = row.dataset.testid!.slice("party-row-".length);
    setPicked((p) => ({ ...p, id }));
    setPickedByClick(true);
    if (window.location.pathname !== a.pathname)
      window.history.pushState(null, "", a.pathname);
  };
  const selected = picked.id ?? rows[0]?.id ?? all[0]?.id;
  const shownTotal = rows.reduce((s, r) => s + r.balance, 0);
  // Card có ích lấp chỗ trống dưới bảng (sang cột ngắn hơn, không kéo giãn).
  const fillKeys = supplier
    ? ["upcoming", "ledger"]
    : ["upcoming", "promises", "ledger"];
  const {
    box: balanceBox,
    target: fillTarget,
    count: fillCount,
  } = useSlotBalance({
    keys: fillKeys,
  });

  return (
    <div className={"pb " + (supplier ? "pb-pay" : "pb-collect")}>
      <header className="page-header pb-header">
        <div>
          <h1>{supplier ? "Nhà cung cấp" : "Sổ theo khách hàng"}</h1>
          <p>
            {supplier
              ? "Hạn trả theo từng lô hàng, kỳ sớm nhất được trừ trước."
              : "Ai đang giữ tiền của tiệm, giữ bao lâu và mức độ cần lưu ý."}
          </p>
        </div>
        {actions.canWrite && (
          <div className="pb-header-actions">
            <button
              type="button"
              className="pb-ghost"
              onClick={() => setAdd(true)}
            >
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
          </div>
        )}
      </header>

      <Block
        id={supplier ? "pb-s-overview" : "pb-c-overview"}
        title={supplier ? "Tổng quan phải trả" : "Tổng quan & ưu tiên hôm nay"}
        desc={
          supplier
            ? "Tổng cần trả, kỳ quá hạn và lịch trả từng tuần so với tiền đang có."
            : "Tiền khách đang giữ, đã nằm bao lâu và nên thu của ai trước hôm nay."
        }
      >
        {supplier ? (
          <PayPlanHero parties={all} summary={summary.data} />
        ) : (
          <CollectHero
            parties={all}
            summary={summary.data}
            filter={filter}
            onFilter={setFilter}
          />
        )}
      </Block>

      <Block
        id={supplier ? "pb-s-list" : "pb-c-list"}
        title={supplier ? "Danh sách nhà cung cấp" : "Danh sách khách hàng"}
        desc={
          supplier
            ? "Nhóm theo hạn trả; chọn một nhà cung cấp để xem chi tiết và đối chiếu theo lô hàng."
            : "Tìm, lọc, sắp xếp; chọn một khách để xem chi tiết, lời hẹn và đối chiếu sổ."
        }
      >
        <div className="pb-layout" ref={balanceBox} onClickCapture={onListClick}>
          <div className="pb-col pb-col-left">
            <section
              className="card pb-master"
              aria-label="Danh sách"
              data-balance-base="left"
            >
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
            {fillKeys.map((k) => (
              <div key={k} className="pb-slot" data-slot={k} />
            ))}
          </div>
          <div className="pb-col pb-col-right">
            {selected ? (
              <PartyDetail
                id={selected}
                role={role}
                scrollOnLoad={!!initialId || pickedByClick}
                slot={fillTarget}
                count={fillCount}
              />
            ) : (
              <section className="card empty" data-balance-base="right">
                <h2>Chọn một {supplier ? "nhà cung cấp" : "khách hàng"}</h2>
                <p className="muted">Thông tin đối chiếu sẽ hiện tại đây.</p>
              </section>
            )}
            <Filler fill="upcoming" target={fillTarget("upcoming")}>
              {supplier ? (
                <PayUpcoming
                  schedule={summary.data?.reports.payableSchedule}
                  limit={fillCount("upcoming")}
                />
              ) : (
                <CollectUpcoming cal={upcomingCal.data} limit={fillCount("upcoming")} />
              )}
            </Filler>
          </div>
        </div>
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
        {!supplier && c.balance < 0 ? (
          <span className="pb-over">Trả dư {formatVnd(-c.balance)}</span>
        ) : c.balance === 0 ? (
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
    </tr>
  );
}

type Summary = {
  reports: Reports;
  weekly: Weekly | null;
  cash: CashDrawer | null;
};

// ---------------- Khách hàng: đi thu tiền ----------------
function CollectHero({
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
  const [promiseFor, setPromiseFor] = useState<{
    id: string;
    balance: number;
  }>();
  const r = summary?.reports;
  const w = summary?.weekly;
  const open = parties.filter((p) => p.balance > 0);
  const buckets = [
    ["a0", "0–7 ngày", r?.aging.d0_7 ?? 0],
    ["a1", "8–30 ngày", r?.aging.d8_30 ?? 0],
    ["a2", "Trên 30 ngày", r?.aging.d31plus ?? 0],
  ] as const;
  const total = Math.max(1, r?.totalOutstanding ?? 0);
  const ratio = w && w.newCredit > 0 ? pct(w.collected, w.newCredit) : null;
  const focus = (r?.collectFirst ?? [])
    .filter((c) => c.balance > 0)
    .slice(0, 3);
  return (
    <div className="pb-hero-grid">
      <section className="card pb-money" aria-label="Tiền đang nằm ở khách">
        <span className="pb-eyebrow">Tiền đang nằm ở khách</span>
        <strong className="pb-money-big">
          {r ? formatVnd(r.totalOutstanding) : "…"}
        </strong>
        <span className="pb-muted">
          {open.length} khách còn số dư ·{" "}
          {open.filter((p) => p.risk.level === "high").length} khách rủi ro cao
        </span>
        <div
          className="pb-aging"
          role="group"
          aria-label="Lọc theo thời gian chờ"
        >
          <div className="pb-aging-bar" aria-hidden="true">
            {buckets.map(([k, , v]) =>
              v > 0 ? (
                <i key={k} className={k} style={{ flexGrow: v }} />
              ) : null,
            )}
          </div>
          <div className="pb-aging-keys">
            {buckets.map(([k, label, v]) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => onFilter(filter === k ? "all" : k)}
              >
                <i className={"pb-sw " + k} aria-hidden="true" />
                <span>
                  {label}
                  <b>{formatVnd(v)}</b>
                </span>
                <small>{pct(v, total)}%</small>
              </button>
            ))}
          </div>
        </div>
        {w && (
          <p className="pb-weeknote">
            Tuần này đã thu <b className="pb-in">{formatVnd(w.collected)}</b>,
            bán chịu mới <b>{formatVnd(w.newCredit)}</b>
            {ratio !== null && (
              <span className={"pb-ratio " + (ratio >= 100 ? "good" : "bad")}>
                {ratio >= 100 ? "▲" : "▼"} thu được {ratio}% số bán chịu
              </span>
            )}
          </p>
        )}
      </section>
      <section className="card pb-focus" aria-label="Ưu tiên thu tiền hôm nay">
        <header className="pb-row">
          <h2>Ưu tiên thu tiền hôm nay</h2>
          <button
            type="button"
            className="pb-link"
            onClick={() => onFilter("high")}
          >
            Tất cả rủi ro cao →
          </button>
        </header>
        {!focus.length && (
          <p className="pb-muted">
            Chưa có khoản nào cần thu gấp. Sổ đang gọn gàng.
          </p>
        )}
        <ol>
          {focus.map((c, i) => (
            <li key={c.id}>
              <span className="pb-rank">{i + 1}</span>
              <Link
                href={partyPath("customer", c.id)}
                className="pb-focus-name"
              >
                <b>{c.name}</b>
                <small>{contactReason(c)}</small>
              </Link>
              <b className="pb-focus-amt">{formatVnd(c.balance)}</b>
              {canWrite && (
                <span className="pb-focus-act">
                  <button
                    type="button"
                    className="primary"
                    onClick={() => openEntry("payment", c.id)}
                  >
                    Nhận tiền
                  </button>
                  <button type="button" onClick={() => setPromiseFor(c)}>
                    Hẹn thanh toán
                  </button>
                </span>
              )}
            </li>
          ))}
        </ol>
      </section>
      {promiseFor && (
        <PromiseSheet
          id={promiseFor.id}
          balance={promiseFor.balance}
          onClose={() => setPromiseFor(undefined)}
          onSaved={ledgerChanged}
        />
      )}
    </div>
  );
}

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

function PayPlanHero({
  parties,
  summary,
}: {
  parties: CustomerSummary[];
  summary: Summary | undefined;
}) {
  const r = summary?.reports;
  const cash = summary?.cash;
  const known = !!cash?.updatedAt;
  const today = calendarToday();
  const { cols, firstShort } = payPlan(
    r?.payableSchedule ?? [],
    known ? cash!.total : null,
    today,
  );
  const max = Math.max(1, ...cols.map((c) => c.covered + c.short));
  const overdueCount = parties.filter(
    (p) => p.nextDue && dueDays(p.nextDue.dueDate) < 0,
  ).length;
  return (
    <div className="pb-hero-grid pay">
      <section className="card pb-money" aria-label="Khả năng trả">
        <span className="pb-eyebrow">Cần trả nhà cung cấp</span>
        <strong className="pb-money-big">
          {r ? formatVnd(r.totalPayable) : "…"}
        </strong>
        <dl className="pb-mini">
          <div className={r && r.overduePay > 0 ? "alert" : ""}>
            <dt>Quá hạn</dt>
            <dd>
              {r ? formatVnd(r.overduePay) : "…"}
              <small>{overdueCount} NCC</small>
            </dd>
          </div>
          <div>
            <dt>7 ngày tới</dt>
            <dd>{r ? formatVnd(r.dueWithin7Days) : "…"}</dd>
          </div>
          <div>
            <dt>Tiền đang có</dt>
            <dd>{known ? formatVnd(cash!.total) : "Chưa nhập"}</dd>
          </div>
        </dl>
        <p
          className={"pb-cover " + (!known ? "" : firstShort ? "bad" : "good")}
        >
          {!known ? (
            <>
              Nhập tiền đang có để biết đủ trả đến khi nào.{" "}
              <Link href="/reports#dong-tien">Nhập ở Báo cáo →</Link>
            </>
          ) : firstShort ? (
            <>
              <b>!</b> Tiền đang có đủ trả các kỳ trước ngày{" "}
              <b>{formatDay(firstShort)}</b>. Từ kỳ đó cần thêm{" "}
              <b>
                {formatVnd(Math.max(0, (r?.totalPayable ?? 0) - cash!.total))}
              </b>{" "}
              (tính cả hết các kỳ).
            </>
          ) : (
            <>✓ Tiền đang có đủ trả toàn bộ các kỳ đã hẹn.</>
          )}
        </p>
      </section>
      <section className="card pb-plan" aria-label="Lịch trả theo tuần">
        <header className="pb-row">
          <h2>Lịch trả theo tuần</h2>
          {known && (
            <span className="pb-legend">
              <span>
                <i className="ok" /> Đủ tiền
              </span>
              <span>
                <i className="short" /> Cần thêm tiền
              </span>
            </span>
          )}
        </header>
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
                <span className="pb-week-val">{t ? compact(t) : "—"}</span>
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
      </section>
    </div>
  );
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
  slot,
  count,
}: {
  id: string;
  role: PartyRole;
  scrollOnLoad: boolean;
  /** Số dòng bố cục chọn cho card co giãn (undefined = đủ). */
  count: (key: string) => number | undefined;
  /** Ô chờ ở cột trái cho card "promises" / "ledger" khi cột trái ngắn hơn. */
  slot: (key: string) => HTMLElement | null;
}) {
  const supplier = role === "supplier";
  const { openEntry, notify, canWrite } = useLedgerActions();
  const [voided, setVoided] = useState<Entry>();
  const [promise, setPromise] = useState(false);
  const [share, setShare] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("all");
  // Bấm "Xem tất cả" thì giữ đủ dòng, không để bố cục cắt bớt nữa.
  const [ledgerAll, setLedgerAll] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const scrolled = useRef(false);
  // Đổi đối tác tại chỗ: đặt lại trạng thái riêng của đối tác trước (không
  // remount, nên dữ liệu cũ vẫn hiện tới khi dữ liệu mới về — không nháy trống).
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) {
    setShownId(id);
    setVoided(undefined);
    setPromise(false);
    setShare(false);
    setLedgerFilter("all");
    setLedgerAll(false);
  }
  useEffect(() => {
    scrolled.current = false;
  }, [id]);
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
  const ledgerLimit = ledgerAll ? undefined : count("ledger");
  const ledgerFit = !ledgerAll && ledger.length > 2;
  const ledgerShown =
    ledgerFit && ledgerLimit !== undefined
      ? ledger.slice(0, Math.max(2, ledgerLimit))
      : ledger;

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
      className={"pb-detail party-detail" + (c.id !== id ? " pb-stale" : "")}
      aria-busy={c.id !== id || undefined}
      ref={ref}
      data-testid="party-detail"
    >
      <div className="card pb-hero" data-balance-base="right">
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
            <span>
              {supplier ? "Cần trả" : c.balance < 0 ? "Trả dư" : "Chưa thu"}
            </span>
            <strong
              data-testid="party-balance"
              className={supplier ? "pay" : c.balance < 0 ? "over" : "collect"}
            >
              {formatVnd(Math.abs(c.balance))}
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
              <button onClick={() => setPromise(true)}>Hẹn thanh toán</button>
              <button onClick={() => setShare(!share)}>Link xem sổ</button>
            </>
          )}
        </div>
        {!supplier && share && <ShareLinkButton id={id} />}
      </div>

      {!supplier && promises.length > 0 && (
        <Filler fill="promises" target={slot("promises")}>
          <PromiseList promises={promises} />
        </Filler>
      )}

      <Filler fill="ledger" target={slot("ledger")}>
        <section
          className="card pb-ledger"
          data-fill-total={ledgerFit ? ledger.length : undefined}
          data-fill-min={2}
          data-fill-hide="no"
          data-fill-pager=""
        >
          <header className="pb-ledger-head">
            <div>
              <h3>
                {supplier ? "Đối chiếu theo lô hàng" : `Đối chiếu sổ ${c.name}`}
              </h3>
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
            <div
              className="pb-ledger-table"
              role="table"
              aria-label="Giao dịch"
            >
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
              {ledgerShown.map((e) => {
                const up = increase(e.kind);
                return (
                  <button
                    key={e.id}
                    type="button"
                    role="row"
                    data-fill-row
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
          {ledgerShown.length < ledger.length && (
            <button
              type="button"
              className="pb-more"
              data-fill-more
              onClick={() => setLedgerAll(true)}
            >
              Xem tất cả {ledger.length} dòng
            </button>
          )}
        </section>
      </Filler>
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

/** Bọc card có thể đổi cột: ở trái thì portal vào ô chờ, ở phải thì để tại chỗ. */
function Filler({
  fill,
  target,
  children,
}: {
  fill: string;
  target: HTMLElement | null;
  children: React.ReactNode;
}) {
  const node = (
    <div className="pb-fill" data-fill={fill}>
      {children}
    </div>
  );
  return target ? createPortal(node, target) : node;
}

/** Khách: các lời hẹn trả sắp tới (quá hẹn trước), từ lịch thu – trả. */
function CollectUpcoming({
  cal,
  limit,
}: {
  cal: CalendarResponse | undefined;
  limit?: number;
}) {
  const { openEntry, canWrite } = useLedgerActions();
  const items = cal
    ? [...cal.overdue, ...cal.events]
        .filter((e) => e.kind === "collect" && e.amount > 0)
        .slice(0, 10)
    : [];
  if (!items.length) return null;
  // Số dòng do bố cục chọn (0 = ẩn để hai cột cân); mặc định 5.
  const fitN = Math.min(limit ?? 5, items.length);
  if (fitN === 0)
    return <span hidden data-fill-total={items.length} data-fill-min={1} />;
  return (
    <section
      className="card pb-upcoming"
      aria-labelledby="pb-up-c"
      data-fill-total={items.length}
      data-fill-min={1}
    >
      <header>
        <h3 id="pb-up-c">Hẹn thu sắp tới</h3>
        <p className="pb-muted">
          Hẹn trong 2 tuần · quá hẹn trước
        </p>
      </header>
      <ul>
        {items.slice(0, fitN).map((e) => (
          <li key={e.id} data-fill-row>
            <Link
              href={partyPath("customer", e.partyId)}
              className="pb-up-name"
            >
              <b>{e.partyName}</b>
              <small>
                {formatDay(e.date)}{" "}
                <span
                  className={
                    "pb-badge " +
                    (e.status === "overdue"
                      ? "od"
                      : e.status === "today"
                        ? "soon"
                        : "")
                  }
                >
                  {e.status === "overdue"
                    ? "Quá hẹn"
                    : e.status === "today"
                      ? "Hôm nay"
                      : dueLabel(e.date)}
                </span>
              </small>
            </Link>
            <b className="pb-up-amt pb-up-in">{formatVnd(e.amount)}</b>
            {canWrite && (
              <button
                type="button"
                className="pb-row-act"
                aria-label={`Nhận tiền từ ${e.partyName}`}
                onClick={() => openEntry("payment", e.partyId)}
              >
                Nhận tiền
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Nhà cung cấp: các kỳ trả gần nhất của mọi NCC. */
function PayUpcoming({
  schedule,
  limit,
}: {
  schedule: PayableDue[] | undefined;
  limit?: number;
}) {
  const { openEntry, canWrite } = useLedgerActions();
  const items = (schedule ?? []).filter((d) => d.amount > 0).slice(0, 10);
  if (!items.length) return null;
  // Số dòng do bố cục chọn (0 = ẩn để hai cột cân); mặc định 5.
  const fitN = Math.min(limit ?? 5, items.length);
  if (fitN === 0)
    return <span hidden data-fill-total={items.length} data-fill-min={1} />;
  return (
    <section
      className="card pb-upcoming"
      aria-labelledby="pb-up-s"
      data-fill-total={items.length}
      data-fill-min={1}
    >
      <header>
        <h3 id="pb-up-s">Các kỳ trả sắp tới</h3>
        <p className="pb-muted">
          Mọi nhà cung cấp · quá hạn trước
        </p>
      </header>
      <ul>
        {items.slice(0, fitN).map((d) => {
          const days = dueDays(d.dueDate);
          return (
            <li key={d.supplierId + d.dueDate} data-fill-row>
              <Link
                href={partyPath("supplier", d.supplierId)}
                className="pb-up-name"
              >
                <b>{d.supplierName}</b>
                <small>
                  {formatDay(d.dueDate)}{" "}
                  <span
                    className={
                      "pb-badge " + (days < 0 ? "od" : days <= 7 ? "soon" : "")
                    }
                  >
                    {dueLabel(d.dueDate)}
                  </span>
                </small>
              </Link>
              <b className="pb-up-amt pb-up-out">{formatVnd(d.amount)}</b>
              {canWrite && (
                <button
                  type="button"
                  className="pb-row-act"
                  aria-label={`Đã trả ${d.supplierName}`}
                  onClick={() => openEntry("payout", d.supplierId)}
                >
                  Đã trả
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
