"use client";
import { usePageContext } from "@/components/assistant/usePageContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  BellRing,
  CalendarCheck,
  CalendarClock,
  HandCoins,
  History,
  IdCard,
  Plus,
  Search,
  Store,
  TriangleAlert,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import type {
  CashDrawer,
  CustomerSummary,
  PayableDue,
  Entry,
  PartyRole,
  Promise_,
  Reports,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { round3 } from "@/lib/client/round3";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { normalizeVi } from "@/lib/core/vi";
import { formatDay, formatVnd } from "@/lib/core/format";
import { calendarToday, shiftDay } from "@/lib/core/calendar";
import {
  dueDays,
  dueLabel,
  initials,
  increase,
  partyPath,
} from "@/lib/client/display";
import { PromiseSheet } from "@/components/customer/PromiseSheet";
import { ShareLinkButton } from "@/components/customer/ShareLinkButton";
import { VoidSheet } from "@/components/customer/VoidSheet";
import { AddCustomerSheet } from "@/components/home/AddCustomerSheet";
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
const supplierDueStatus = (date: string) => {
  const days = dueDays(date);
  return days < 0
    ? `Trễ ${-days} ngày`
    : days === 0
      ? "Đến hạn hôm nay"
      : `Còn ${days} ngày`;
};
const RISK_TEXT = {
  high: "Cần nhắc gấp",
  medium: "Nên nhắc",
  low: "Bình thường",
} as const;
const reminderReason = (c: CustomerSummary) => {
  const missed = c.risk.reasons.find(
    (r) => r.code === "missed_promises",
  )?.value;
  return missed
    ? `Đã trễ hẹn ${missed} lần`
    : `Nợ ${daysSince(c.oldestUnpaidAt) ?? 0} ngày chưa trả`;
};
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
const CUSTOMER_FILTERS: Filter[] = [
  { key: "all", label: "Tất cả", test: () => true },
  { key: "balance", label: "Còn nợ", test: (c) => c.balance > 0 },
  {
    key: "high",
    label: "Cần nhắc gấp",
    test: (c) => c.balance > 0 && c.risk.level === "high",
  },
];
const SUPPLIER_FILTERS: Filter[] = [
  { key: "all", label: "Tất cả", test: () => true },
  { key: "balance", label: "Còn nợ", test: (c) => c.balance > 0 },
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
    label: "Nợ nhiều nhất",
    cmp: (a, b) => b.balance - a.balance,
  },
  {
    key: "oldest",
    label: "Nợ lâu nhất",
    cmp: (a, b) =>
      (a.oldestUnpaidAt ?? "9999").localeCompare(b.oldestUnpaidAt ?? "9999") ||
      b.balance - a.balance,
  },
  {
    key: "risk",
    label: "Cần nhắc gấp trước",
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
    label: "Lần trả tới nhiều nhất",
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
    useCallback(() => api.listCustomers({ role }), [role]),
  );
  const summary = useLedgerLoad(
    useCallback(async () => {
      const [reports, cash] = await Promise.all([
        api.getReports(),
        round3.cash().catch(() => null),
      ]);
      return { reports, cash };
    }, []),
  );

  const all = useMemo(() => data.data ?? [], [data.data]);
  const counts = Object.fromEntries(
    filters.map((f) => [f.key, all.filter(f.test).length]),
  );
  const activeFilter = filters.find((f) => f.key === filter) ?? filters[0];
  const sort = sorts.find((s) => s.key === sortKey) ?? sorts[0];
  const rows = all
    .filter(
      (c) =>
        activeFilter.test(c) && normalizeVi(c.name).includes(normalizeVi(q)),
    )
    .sort(sort.cmp);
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
      const m = window.location.pathname.match(
        /^\/(customers|suppliers)\/([^/]+)$/,
      );
      if (window.location.pathname === base)
        setPicked((p) => ({ ...p, id: undefined }));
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
  const pageScope = useRef<HTMLDivElement>(null);
  usePageContext(() => {
    const partyId = window.location.pathname.split("/")[2];
    const currentParty = all.find((c) => c.id === partyId);
    const history = partyId ? Array.from(pageScope.current?.querySelectorAll<HTMLElement>(
      `[data-assistant-party-id="${partyId.replace(/[^a-zA-Z0-9-]/g, "")}"] [data-assistant-entry]`,
    ) ?? []).filter((el) => el.checkVisibility()).slice(0, 10)
      .map((el) => JSON.parse(el.dataset.assistantEntry!)) : [];
    return {
      title: partyId && currentParty ? currentParty.name : supplier ? "Nhà cung cấp" : "Khách hàng",
      view: partyId ? undefined : { filter: activeFilter.label, sort: sortKey, search: q },
      summary: JSON.stringify(partyId ? {
        role, currentParty: currentParty ? { name: currentParty.name, balance: currentParty.balance } : null,
        recentHistory: history,
      } : {
        role, filter, shown: rows.length,
        parties: rows.slice(0, 30).map((c) => ({ name: c.name, balance: c.balance })),
      }),
    };
  }, pageScope);
  const shownTotal = rows.reduce((s, r) => s + r.balance, 0);
  // Card có ích lấp chỗ trống dưới bảng (sang cột ngắn hơn, không kéo giãn).
  const fillKeys = supplier ? ["ledger"] : ["promises", "ledger"];
  const {
    box: balanceBox,
    target: fillTarget,
    count: fillCount,
  } = useSlotBalance({
    keys: fillKeys,
  });

  return (
    <div ref={pageScope} className={"pb " + (supplier ? "pb-pay" : "pb-collect")}>
      <header className="page-header pb-header">
        <div>
          <h1>{supplier ? "Nhà cung cấp" : "Khách hàng nợ tiệm"}</h1>
          {supplier && <p>Tiệm còn nợ ai, bao giờ phải trả.</p>}
        </div>
        {actions.canWrite && (
          <div className="pb-header-actions">
            <button
              type="button"
              className="pb-ghost"
              onClick={() => setAdd(true)}
            >
              <Plus size={18} aria-hidden="true" />
              {supplier ? "Thêm nhà cung cấp" : "Thêm khách"}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() =>
                actions.openEntry(supplier ? "purchase" : "credit")
              }
            >
              <Plus size={18} aria-hidden="true" />
              {supplier ? "Nhập hàng trả sau" : "Ghi khách mua chịu"}
            </button>
          </div>
        )}
      </header>

      {supplier && <PayPlanHero summary={summary.data} />}
      <div className="pb-layout" ref={balanceBox} onClickCapture={onListClick}>
        <div className="pb-col pb-col-left">
          {!supplier && <CollectMoney parties={all} summary={summary.data} />}
          <section
            className="card pb-master"
            aria-label="Danh sách"
            data-balance-base="left"
          >
            <h2 className="pb-list-title pb-ttl">
              {supplier ? (
                <span className="pb-ico pay" aria-hidden="true">
                  <Store size={22} />
                </span>
              ) : (
                <span className="pb-ico collect" aria-hidden="true">
                  <Users size={22} />
                </span>
              )}
              {supplier ? "Tất cả nhà cung cấp" : "Tất cả khách"}
            </h2>
            <div className="pb-controls">
              <label className="pb-search">
                <Search size={18} aria-hidden="true" />
                <input
                  data-search-parties
                  aria-label={supplier ? "Tìm nhà cung cấp" : "Tìm khách"}
                  value={q}
                  placeholder={supplier ? "Tìm nhà cung cấp…" : "Tìm theo tên…"}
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
                {rows.length} {supplier ? "nhà cung cấp" : "khách"} trong danh
                sách
                {filter !== "all" || q ? (
                  <>
                    {" "}
                    · còn nợ <b>{formatVnd(shownTotal)}</b>
                  </>
                ) : null}
              </p>
            )}
            {supplier ? (
              <SupplierSchedule
                rows={rows.slice(0, limit)}
                selected={selected}
              />
            ) : (
              <div className="table-scroll">
                <table
                  className="pb-table"
                  data-testid={supplier ? "supplier-table" : "customer-table"}
                >
                  <thead>
                    <tr>
                      <th>Khách</th>
                      <th className="num">Còn nợ</th>
                      <th>Nợ bao lâu</th>
                      <th>Mức cần nhắc</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((c) => (
                      <PartyRow
                        key={c.id}
                        c={c}
                        role={role}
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
                      : supplier
                        ? "Chưa có nhà cung cấp trong sổ."
                        : "Chưa có khách trong sổ."}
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
          {!supplier && <CollectHero summary={summary.data} />}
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
              <p className="muted">Thông tin và lịch sử sẽ hiện tại đây.</p>
            </section>
          )}
        </div>
      </div>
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
  selected,
}: {
  c: CustomerSummary;
  role: PartyRole;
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
                  ? `Lần trả gần nhất ${formatDay(c.lastPaymentAt)}`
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
            {supplier ? "Đã trả đủ" : "Đã trả hết"}
          </span>
        ) : (
          <b>{formatVnd(c.balance)}</b>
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
            <span className="pb-muted">Đã trả hết</span>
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
            <span className="pb-muted">Đã trả hết</span>
          )
        ) : c.balance > 0 ? (
          <span
            className={"pb-risk " + c.risk.level}
            title={c.risk.explanation}
          >
            {RISK_TEXT[c.risk.level]}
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
  cash: CashDrawer | null;
};

// ---------------- Khách hàng: đi thu tiền ----------------
function CollectMoney({
  parties,
  summary,
}: {
  parties: CustomerSummary[];
  summary: Summary | undefined;
}) {
  const open = parties.filter((p) => p.balance > 0);
  return (
    <section
      className="card pb-money"
      data-balance-base="left"
      aria-label="Khách đang nợ tiệm"
    >
      <h2 className="pb-ttl">
        <span className="pb-ico collect" aria-hidden="true">
          <HandCoins size={22} />
        </span>
        Khách đang nợ tiệm:
      </h2>
      <strong className="pb-money-big">
        {summary ? formatVnd(summary.reports.totalOutstanding) : "…"}
      </strong>
      <p className="pb-muted">
        {open.length} khách chưa trả hết ·{" "}
        {open.filter((p) => p.risk.level === "high").length} khách hay trễ hẹn
      </p>
    </section>
  );
}

function CollectHero({ summary }: { summary: Summary | undefined }) {
  const { openEntry, canWrite } = useLedgerActions();
  const [promiseFor, setPromiseFor] = useState<{
    id: string;
    balance: number;
  }>();
  const r = summary?.reports;
  const focus = (r?.collectFirst ?? [])
    .filter((c) => c.balance > 0)
    .slice(0, 3);
  return (
    <>
      <section
        className="card pb-focus"
        data-balance-base="right"
        aria-label="Hôm nay nên nhắc ai trả tiền?"
      >
        <h2 className="pb-ttl">
          <span className="pb-ico warn" aria-hidden="true">
            <BellRing size={22} />
          </span>
          Hôm nay nên nhắc ai trả tiền?
        </h2>
        {!focus.length && (
          <p className="pb-muted">
            Chưa có khoản nào cần thu gấp. Sổ đang gọn gàng.
          </p>
        )}
        <ol>
          {focus.map((c) => (
            <li key={c.id}>
              <Link
                href={partyPath("customer", c.id)}
                className="pb-focus-name"
              >
                <b>{c.name}</b>
                <small>{reminderReason(c)}</small>
              </Link>
              <span className="pb-focus-amt">
                <small>Còn nợ tiệm</small>
                <b>{formatVnd(c.balance)}</b>
              </span>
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
                    Hẹn ngày trả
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
    </>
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

function PayPlanHero({ summary }: { summary: Summary | undefined }) {
  const r = summary?.reports;
  const cash = summary?.cash;
  const known = !!cash?.updatedAt;
  const today = calendarToday();
  const { firstShort } = payPlan(
    r?.payableSchedule ?? [],
    known ? cash!.total : null,
    today,
  );
  return (
    <div className="pb-hero-grid pay">
      <section className="card pb-money" aria-label="Khả năng trả">
        <h2 className="pb-ttl">
          <span className="pb-ico pay" aria-hidden="true">
            <Truck size={22} />
          </span>
          Tiệm còn nợ nhà cung cấp:
        </h2>
        <strong className="pb-money-big">
          {r ? formatVnd(r.totalPayable) : "…"}
        </strong>
        <dl className="pb-mini">
          <div className={r && r.overduePay > 0 ? "alert" : ""}>
            <dt>
              <span className="pb-ico late" aria-hidden="true">
                <TriangleAlert size={22} />
              </span>
              Đã trễ hạn
            </dt>
            <dd>
              {r
                ? r.overduePay > 0
                  ? formatVnd(r.overduePay)
                  : "Không có"
                : "…"}
            </dd>
          </div>
          <div>
            <dt>
              <span className="pb-ico week" aria-hidden="true">
                <CalendarClock size={22} />
              </span>
              <span>
                Sắp đến hạn trả
                <small>{`Từ hôm nay ${formatDay(today)} đến ${formatDay(shiftDay(today, 6))}`}</small>
              </span>
            </dt>
            <dd>{r ? formatVnd(r.dueWithin7Days) : "…"}</dd>
          </div>
          <div>
            <dt>
              <span className="pb-ico cap" aria-hidden="true">
                <Wallet size={22} />
              </span>
              Tiền tiệm đang có
            </dt>
            <dd>{known ? formatVnd(cash!.total) : "Chưa nhập"}</dd>
          </div>
        </dl>
        <p
          className={"pb-cover " + (!known ? "" : firstShort ? "bad" : "good")}
        >
          {!known ? (
            <>
              Nhập tiền vốn của tiệm ở trang Tổng quan.{" "}
              <Link href="/so">Đến Tổng quan →</Link>
            </>
          ) : firstShort ? (
            <>
              <b>!</b> Tiền tiệm có đủ trả các khoản trước ngày{" "}
              <b>{formatDay(firstShort)}</b>. Từ ngày đó cần thêm{" "}
              <b>
                {formatVnd(Math.max(0, (r?.totalPayable ?? 0) - cash!.total))}
              </b>{" "}
              để trả hết tiền hàng.
            </>
          ) : (
            <>✓ Tiền tiệm có đủ trả hết các khoản đã hẹn.</>
          )}
        </p>
      </section>
    </div>
  );
}

function SupplierSchedule({
  rows,
  selected,
}: {
  rows: CustomerSummary[];
  selected: string | undefined;
}) {
  const { openEntry, canWrite } = useLedgerActions();
  const today = calendarToday();
  const sunday = shiftDay(mondayOf(today), 6);
  const nextSunday = shiftDay(sunday, 7);
  const groups = [
    { key: "od", label: "Đã trễ hạn", test: (d: string) => d < today },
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
    {
      key: "undated",
      label: "Chưa hẹn ngày trả",
      items: rest.filter((r) => r.balance > 0),
    },
    {
      key: "none",
      label: "Đã trả đủ",
      items: rest.filter((r) => r.balance <= 0),
    },
  ].filter((g) => g.items.length);
  return (
    <div className="table-scroll">
      <table className="pb-table pb-sched" data-testid="supplier-table">
        <thead>
          <tr>
            <th>Nhà cung cấp</th>
            <th>Hạn trả gần nhất</th>
            <th className="num">Số tiền phải trả</th>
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
                  {g.label} <small>· {g.items.length} nhà cung cấp</small>
                </span>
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
                            ? `Tiệm còn nợ ${formatVnd(c.balance)}`
                            : "Đã trả đủ"}
                        </small>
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
                      <span className="pb-muted">Đã trả hết</span>
                    )}
                  </td>
                  <td className="num">
                    {c.nextDue ? (
                      <b>{formatVnd(c.nextDue.amount)}</b>
                    ) : (
                      <span className="pb-muted">Đã trả hết</span>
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
        <p className="skeleton">Đang mở lịch sử…</p>
      </section>
    );
  const { customer: c, entries, promises, schedule } = load.data;
  if (c.role !== role)
    return <p className="error">Tên này không thuộc sổ đang xem.</p>;

  const live = entries.filter((e) => !e.voidedAt);
  const totalUp = live
    .filter((e) => increase(e.kind))
    .reduce((s, e) => s + e.amount, 0);
  const totalDown = live
    .filter((e) => !increase(e.kind))
    .reduce((s, e) => s + e.amount, 0);
  const missed = promises.filter((p) => p.status === "missed").length;
  const lastPayAt =
    live
      .filter((e) => !increase(e.kind))
      .map((e) => e.occurredAt)
      .sort()
      .at(-1) ?? c.lastPaymentAt;
  const lastPay = daysSince(lastPayAt);

  // Running balance, oldest first, voided entries skipped.
  const { after } = runningBalance(live);
  const ledger = entries.filter(
    (e) =>
      ledgerFilter === "all" ||
      (ledgerFilter === "up" ? increase(e.kind) : !increase(e.kind)),
  );
  const ledgerLimit = ledgerAll ? undefined : count("ledger");
  const ledgerMinimum = supplier ? 1 : 2;
  const ledgerFit = !ledgerAll && ledger.length > ledgerMinimum;
  const ledgerShown =
    ledgerFit && ledgerLimit !== undefined
      ? ledger.slice(0, Math.max(ledgerMinimum, ledgerLimit))
      : ledger;

  const stats = supplier
    ? [
        ["Tổng nhập trả sau", formatVnd(totalUp)],
        ["Đã trả", formatVnd(totalDown)],
        ["Còn mấy lần phải trả", `${schedule.length} lần`],
        [
          "Lần trả gần nhất",
          lastPay === null
            ? "Chưa có"
            : lastPay === 0
              ? "Hôm nay"
              : `${lastPay} ngày trước`,
        ],
      ]
    : [
        ["Tổng đã mua chịu", formatVnd(totalUp)],
        ["Đã trả", formatVnd(totalDown)],
        ["Khách hứa trả", `${promises.length} lần, trễ ${missed} lần`],
        [
          "Lần trả gần nhất",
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
      data-assistant-party-id={id}
    >
      <div className="card pb-hero" data-balance-base="right">
        <h3 className="pb-detail-title pb-ttl">
          {supplier ? (
            <span className="pb-ico pay" aria-hidden="true">
              <IdCard size={22} />
            </span>
          ) : (
            <span className="pb-ico collect" aria-hidden="true">
              <IdCard size={22} />
            </span>
          )}
          {supplier
            ? "Thông tin chi tiết nhà cung cấp"
            : "Thông tin chi tiết khách hàng"}
        </h3>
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
                  {RISK_TEXT[c.risk.level]}
                </span>
              )}
            </p>
          </div>
          <div className="pb-hero-amount">
            <span>
              {supplier
                ? "Tiệm còn nợ"
                : c.balance < 0
                  ? "Khách trả dư"
                  : "Còn nợ tiệm"}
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
        {supplier && schedule.length > 0 && (
          <div className="due-boxes pb-dues">
            {schedule.map((d) => (
              <div
                className={`due-box ${dueDays(d.dueDate) < 0 ? "od" : dueDays(d.dueDate) <= 7 ? "soon" : ""}`}
                key={d.dueDate}
              >
                <strong>
                  <span className="pb-due-status">
                    {supplierDueStatus(d.dueDate)}
                  </span>
                  {" · "}
                  {dueDays(d.dueDate) <= 0 ? "cần trả" : "trả"}{" "}
                  {formatVnd(d.amount)}
                </strong>
                <span>Hạn {formatDay(d.dueDate)}</span>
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
                Ghi là đã trả tiền
              </button>
              <button onClick={() => openEntry("purchase", id)}>
                Nhập hàng trả sau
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
              <button onClick={() => openEntry("credit", id)}>
                Ghi thêm nợ
              </button>
              <button onClick={() => setPromise(true)}>Hẹn ngày trả</button>
              <button onClick={() => setShare(!share)}>
                Gửi sổ cho khách xem
              </button>
            </>
          )}
        </div>
        {!supplier && share && <ShareLinkButton id={id} />}
      </div>

      {!supplier && promises.length > 0 && (
        <Filler fill="promises" target={slot("promises")}>
          <PromiseList promises={promises} name={c.name} />
        </Filler>
      )}

      <Filler fill="ledger" target={slot("ledger")}>
        <section
          className="card pb-ledger"
          data-assistant-party-id={id}
          data-fill-total={ledgerFit ? ledger.length : undefined}
          data-fill-min={ledgerMinimum}
          data-fill-hide="no"
          data-fill-pager=""
        >
          <header className="pb-ledger-head">
            <div>
              <h3 className="pb-ttl">
                {supplier ? (
                  <span className="pb-ico pay" aria-hidden="true">
                    <History size={22} />
                  </span>
                ) : (
                  <span className="pb-ico collect" aria-hidden="true">
                    <History size={22} />
                  </span>
                )}
                {supplier
                  ? "Lịch sử nhập hàng & trả tiền"
                  : "Lịch sử mua chịu và trả tiền"}
              </h3>
              <p className="pb-ledger-of">của {c.name}</p>
            </div>
            <div className="pb-seg" role="group" aria-label="Lọc giao dịch">
              {(
                [
                  ["all", "Tất cả"],
                  ["up", supplier ? "Nhập hàng" : "Mua chịu"],
                  ["down", "Đã trả"],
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
          {!entries.length ? (
            <p className="pb-muted">
              Chưa có giao dịch. Ghi khoản đầu tiên để bắt đầu ghi sổ.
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
                  Còn nợ
                </span>
              </div>
              {ledgerShown.map((e) => {
                const up = increase(e.kind);
                return (
                  <button
                    key={e.id}
                    type="button"
                    role="row"
                    data-assistant-entry={JSON.stringify({ kind: e.kind, amount: e.amount, occurredAt: e.occurredAt, note: e.note, voided: !!e.voidedAt })}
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
                      <b>
                        {supplier
                          ? up
                            ? "Nhập hàng"
                            : "Trả tiền"
                          : up
                            ? "Mua chịu"
                            : "Trả tiền"}
                      </b>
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
                        "pb-amt-labelled " +
                        (e.voidedAt
                          ? ""
                          : up
                            ? supplier
                              ? "pay"
                              : "up"
                            : "down")
                      }
                    >
                      <small>
                        {up
                          ? supplier
                            ? "Nợ thêm"
                            : "Mua chịu thêm"
                          : "Đã trả"}
                      </small>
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

function PromiseList({
  promises,
  name,
}: {
  promises: Promise_[];
  name: string;
}) {
  const sorted = [...promises].sort((a, b) =>
    b.dueDate.localeCompare(a.dueDate),
  );
  const [all, setAll] = useState(false);
  const shown = all ? sorted : sorted.slice(0, 4);
  return (
    <section className="card pb-promises">
      <header className="pb-ledger-head">
        <h3 className="pb-ttl">
          <span className="pb-ico collect" aria-hidden="true">
            <CalendarCheck size={22} />
          </span>
          Các lần khách hứa trả
        </h3>
        <p className="pb-ledger-of">của {name}</p>
      </header>
      <ul>
        {shown.map((p) => {
          const d = dueDays(p.dueDate);
          const st =
            p.status === "kept"
              ? ["kept", "Đã trả"]
              : p.status === "missed"
                ? ["missed", `Trễ hẹn${d < 0 ? ` ${-d} ngày` : ""}`]
                : d < 0
                  ? ["missed", `Trễ hẹn ${-d} ngày`]
                  : ["open", dueLabel(p.dueDate)];
          return (
            <li key={p.id}>
              <span className="pb-date">
                Hứa trả ngày {formatDay(p.dueDate)}
              </span>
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
