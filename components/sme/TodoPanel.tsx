"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  BellRing,
  CalendarPlus,
  Check,
  ChevronDown,
  Clock,
  HandCoins,
  RefreshCw,
  Sparkles,
  TrendingDown,
  Truck,
  Undo2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type {
  CustomerSummary,
  TodoItem,
  TodoKind,
  TodoResponse,
} from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { calendarToday } from "@/lib/core/calendar";
import { formatDay } from "@/lib/core/format";
import { dueDays } from "@/lib/client/display";
import { PromiseSheet } from "@/components/customer/PromiseSheet";
import "./money.css";
import "./todo.css";

const ICONS: Record<TodoKind, LucideIcon> = {
  collect: HandCoins,
  remind: BellRing,
  promise: CalendarPlus,
  pay: Truck,
  cash: Wallet,
  reconcile: ArrowDownLeft,
  review: TrendingDown,
};
const ACTION_LABEL: Record<TodoItem["action"]["type"], string> = {
  remind: "Nhắc",
  payment: "Nhận tiền",
  promise: "Hẹn ngày",
  payout: "Ghi đã trả",
  link: "Xem",
};
const PRIORITY_TEXT = {
  high: "Gấp",
  medium: "Nên làm",
  low: "Khi rảnh",
} as const;

type Marks = { done: string[]; later: string[] };
const emptyMarks: Marks = { done: [], later: [] };
const markKey = (shopId: string) => `todo:${shopId}:${calendarToday()}`;
function readMarks(shopId: string): Marks {
  try {
    const v = localStorage.getItem(markKey(shopId));
    return v ? { ...emptyMarks, ...(JSON.parse(v) as Marks) } : emptyMarks;
  } catch {
    return emptyMarks;
  }
}
function writeMarks(shopId: string, m: Marks) {
  try {
    localStorage.setItem(markKey(shopId), JSON.stringify(m));
  } catch {
    /* private mode: state lives for this visit only */
  }
}

function dueChip(d: string | null) {
  if (!d) return null;
  const n = dueDays(d);
  if (n < 0) return { cls: "od", text: `Quá hạn ${-n} ngày` };
  if (n === 0) return { cls: "today", text: "Hôm nay" };
  if (n === 1) return { cls: "soon", text: "Ngày mai" };
  return { cls: "", text: formatDay(d) };
}

export function TodoPanel({
  shopId,
  customers,
  compact = false,
}: {
  shopId: string;
  customers: CustomerSummary[];
  compact?: boolean;
}) {
  const SHOW = compact ? 3 : 4;
  const router = useRouter();
  const { openEntry, canWrite } = useLedgerActions();
  const [refreshing, setRefreshing] = useState(false);
  const [fresh, setFresh] = useState<TodoResponse>();
  const load = useLedgerLoad(useCallback(() => api.getTodos(), []));
  const data =
    fresh && load.data && fresh.generatedAt > load.data.generatedAt
      ? fresh
      : load.data;

  // The API answers instantly with rule-based todos and rewrites them with AI in
  // the background; pick up the AI version once, a little later.
  const ruleBasedAt = data && !data.usedAi ? data.generatedAt : null;
  useEffect(() => {
    if (!ruleBasedAt) return;
    let alive = true;
    const t = setTimeout(() => {
      api
        .getTodos()
        .then((next) => {
          if (alive && next.usedAi) setFresh(next);
        })
        .catch(() => {});
    }, 15000);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [ruleBasedAt]);

  const [marks, setMarks] = useState<Marks>(emptyMarks);
  useEffect(() => {
    const m = readMarks(shopId);
    queueMicrotask(() => setMarks(m));
  }, [shopId]);
  const update = (fn: (m: Marks) => Marks) =>
    setMarks((m) => {
      const next = fn(m);
      writeMarks(shopId, next);
      return next;
    });
  const toggleDone = (id: string) =>
    update((m) => ({
      ...m,
      done: m.done.includes(id)
        ? m.done.filter((x) => x !== id)
        : [...m.done, id],
    }));
  const later = (id: string) =>
    update((m) => ({ ...m, later: [...m.later, id] }));
  const unlater = () => update((m) => ({ ...m, later: [] }));

  const [expanded, setExpanded] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [promiseFor, setPromiseFor] = useState<string>();

  const items = useMemo(() => data?.items ?? [], [data]);
  const open = items.filter(
    (i) => !marks.done.includes(i.id) && !marks.later.includes(i.id),
  );
  const done = items.filter((i) => marks.done.includes(i.id));
  const snoozed = items.filter(
    (i) => marks.later.includes(i.id) && !marks.done.includes(i.id),
  );
  const shown = expanded ? open : open.slice(0, SHOW);
  const progress = items.length
    ? Math.round((done.length / items.length) * 100)
    : 0;

  const run = (item: TodoItem) => {
    const a = item.action;
    if (a.type === "remind") router.push(`/customers/${a.customerId}/remind`);
    else if (a.type === "payment") openEntry("payment", a.customerId);
    else if (a.type === "payout") openEntry("payout", a.supplierId);
    else if (a.type === "promise") setPromiseFor(a.customerId);
    else if (a.href.startsWith("/so#")) {
      document
        .getElementById(a.href.slice(4))
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else router.push(a.href);
  };
  const refresh = async () => {
    setRefreshing(true);
    try {
      setFresh(await api.getTodos(true));
    } finally {
      setRefreshing(false);
    }
  };

  const updated = data
    ? new Date(data.generatedAt).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Ho_Chi_Minh",
      })
    : null;
  const promiseParty = customers.find((c) => c.id === promiseFor);

  return (
    <section
      className={"card td" + (compact ? " td-compact" : "")}
      aria-labelledby="td-title"
    >
      <header className="td-head">
        <div className="td-title">
          <span className="td-spark" aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <div>
            <h2 id="td-title">Việc nên làm hôm nay</h2>
            <p className="td-meta">
              {data ? (
                <>
                  <span className={"td-src " + (data.usedAi ? "ai" : "")}>
                    {data.usedAi ? "AI gợi ý từ sổ" : "Gợi ý từ số liệu sổ"}
                  </span>
                  {updated && <> · cập nhật {updated}</>}
                </>
              ) : (
                "AI đang đọc sổ…"
              )}
            </p>
          </div>
        </div>
        <div className="td-tools">
          {items.length > 0 && (
            <div
              className="td-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={items.length}
              aria-valuenow={done.length}
              aria-label="Tiến độ việc hôm nay"
            >
              <span>
                <b>{done.length}</b>/{items.length} đã xong
              </span>
              <i aria-hidden="true">
                <i style={{ width: progress + "%" }} />
              </i>
            </div>
          )}
          <button
            type="button"
            className="td-refresh"
            onClick={() => void refresh()}
            disabled={refreshing || !data}
            aria-label="Gợi ý lại"
            title="Gợi ý lại theo số liệu mới nhất"
          >
            <RefreshCw
              size={18}
              aria-hidden="true"
              className={refreshing ? "spin" : ""}
            />
          </button>
        </div>
      </header>

      {load.error && !data && (
        <div className="td-empty">
          <p>Chưa lấy được gợi ý. {load.error}</p>
          <button type="button" onClick={() => void load.refresh()}>
            Thử lại
          </button>
        </div>
      )}

      {!data && !load.error && (
        <ul className="td-list" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="td-skel" />
          ))}
        </ul>
      )}

      {data && (
        <>
          {data.summary && <p className="td-summary">{data.summary}</p>}
          {!items.length ? (
            <div className="td-empty good">
              <Check size={22} aria-hidden="true" />
              <p>Hôm nay sổ gọn, không có việc gấp. Hẹn gặp lại ngày mai!</p>
            </div>
          ) : !open.length ? (
            <div className="td-empty good">
              <Check size={22} aria-hidden="true" />
              <p>
                Xong hết việc hôm nay
                {snoozed.length ? `, còn ${snoozed.length} việc để sau` : ""}.
                Tuyệt vời!
              </p>
            </div>
          ) : (
            <ul className="td-list">
              {shown.map((item) => (
                <TodoRow
                  key={item.id}
                  item={item}
                  canWrite={canWrite}
                  onRun={() => run(item)}
                  onDone={() => toggleDone(item.id)}
                  onLater={() => later(item.id)}
                />
              ))}
            </ul>
          )}
          <div className="td-foot">
            {open.length > SHOW && (
              <button
                type="button"
                className="td-link"
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? "Thu gọn" : `Xem thêm ${open.length - SHOW} việc`}
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={expanded ? "up" : ""}
                />
              </button>
            )}
            {done.length > 0 && (
              <button
                type="button"
                className="td-link"
                onClick={() => setShowDone(!showDone)}
              >
                {showDone ? "Ẩn việc đã xong" : `Đã xong (${done.length})`}
              </button>
            )}
            {snoozed.length > 0 && (
              <button type="button" className="td-link" onClick={unlater}>
                <Undo2 size={16} aria-hidden="true" /> Hiện lại {snoozed.length}{" "}
                việc để sau
              </button>
            )}
          </div>
          {showDone && done.length > 0 && (
            <ul className="td-list td-done-list">
              {done.map((item) => (
                <TodoRow
                  key={item.id}
                  item={item}
                  done
                  canWrite={canWrite}
                  onRun={() => run(item)}
                  onDone={() => toggleDone(item.id)}
                  onLater={() => later(item.id)}
                />
              ))}
            </ul>
          )}
          {data.usedAi && (
            <p className="td-note">
              AI chỉ sắp xếp và diễn đạt; số tiền do sổ tính. Bạn kiểm tra lại
              trước khi làm.
            </p>
          )}
        </>
      )}

      {promiseFor && promiseParty && (
        <PromiseSheet
          id={promiseFor}
          balance={promiseParty.balance}
          onClose={() => setPromiseFor(undefined)}
          onSaved={() => {
            ledgerChanged();
            update((m) => ({
              ...m,
              done: [
                ...m.done,
                ...items
                  .filter(
                    (i) =>
                      i.action.type === "promise" && i.partyId === promiseFor,
                  )
                  .map((i) => i.id),
              ],
            }));
          }}
        />
      )}
    </section>
  );
}

function TodoRow({
  item,
  done = false,
  canWrite,
  onRun,
  onDone,
  onLater,
}: {
  item: TodoItem;
  done?: boolean;
  canWrite: boolean;
  onRun: () => void;
  onDone: () => void;
  onLater: () => void;
}) {
  const Icon = ICONS[item.kind];
  const chip = dueChip(item.dueDate);
  const writes =
    item.action.type === "payment" ||
    item.action.type === "payout" ||
    item.action.type === "promise";
  return (
    <li
      className={`td-item ${item.priority} ${item.kind}${done ? " done" : ""}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        className="td-check"
        onClick={onDone}
        aria-label={
          (done ? "Bỏ đánh dấu xong: " : "Đánh dấu xong: ") + item.title
        }
      >
        <Check size={16} aria-hidden="true" />
      </button>
      <span className={"td-icon " + item.kind} aria-hidden="true">
        <Icon size={18} />
      </span>
      <div className="td-body">
        <p className="td-item-title">
          <span className={"td-pri " + item.priority}>
            {PRIORITY_TEXT[item.priority]}
          </span>
          {item.title}
        </p>
        <p className="td-reason">{item.reason}</p>
        {(chip || item.impact) && (
          <p className="td-chips">
            {chip && (
              <span className={"td-chip " + chip.cls}>
                <Clock size={13} aria-hidden="true" /> {chip.text}
              </span>
            )}
            {item.impact && (
              <span className="td-chip impact">{item.impact}</span>
            )}
          </p>
        )}
      </div>
      {!done && (
        <div className="td-actions">
          {(!writes || canWrite) && (
            <button
              type="button"
              className={item.priority === "high" ? "primary" : ""}
              onClick={onRun}
            >
              {ACTION_LABEL[item.action.type]}
            </button>
          )}
          <button
            type="button"
            className="td-later"
            onClick={onLater}
            aria-label={"Để sau: " + item.title}
          >
            Để sau
          </button>
        </div>
      )}
    </li>
  );
}
