"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, RefreshCw, Undo2 } from "lucide-react";
import type { CustomerSummary, TodoItem, TodoResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { calendarToday } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import { dueDays } from "@/lib/client/display";
import { PromiseSheet } from "@/components/customer/PromiseSheet";
import { Sheet } from "@/components/ui/Sheet";
import { Incoming } from "./Round3";
import "./money.css";
import "./todo.css";

const ACTION_LABEL: Record<TodoItem["action"]["type"], string> = {
  remind: "Nhận tiền",
  payment: "Nhận tiền",
  promise: "Hẹn ngày trả",
  payout: "Ghi là đã trả tiền",
  link: "Xem chi tiết",
};
function todoSentence(item: TodoItem) {
  const days = item.dueDate ? dueDays(item.dueDate) : null;
  const when =
    days === null
      ? ""
      : days < 0
        ? ` — đã trễ ${-days} ngày`
        : days === 0
          ? " hôm nay"
          : ` — còn ${days} ngày`;
  if (item.partyName && item.amount !== null) {
    const money = formatVnd(item.amount);
    if (item.kind === "collect" || item.kind === "remind")
      return days !== null && days < 0
        ? `Nhắc ${item.partyName} trả ${money}${when}.`
        : `${item.partyName} hẹn trả ${money}${when}.`;
    if (item.kind === "pay") return `Trả ${item.partyName} ${money}${when}.`;
    if (item.kind === "promise")
      return `Hẹn ${item.partyName} ngày trả ${money}.`;
  }
  return `${item.title}. ${item.reason}`
    .replaceAll("NCC", "nhà cung cấp")
    .replace(/gạch sổ/gi, "ghi nhận tiền")
    .replace(/đối chiếu/gi, "kiểm tra")
    .replaceAll("nguồn vốn", "tiền vốn");
}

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

export function TodoPanel({
  shopId,
  customers,
  compact = false,
  onOpenList,
}: {
  shopId: string;
  customers: CustomerSummary[];
  compact?: boolean;
  onOpenList?: () => void;
}) {
  const SHOW = 3;
  const router = useRouter();
  const { openEntry, canWrite } = useLedgerActions();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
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

  const [page, setPage] = useState(0);
  const [showIncoming, setShowIncoming] = useState(false);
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
  const visible = showDone && done.length ? done : open;
  const pageIndex = Math.min(
    page,
    Math.max(0, Math.ceil(visible.length / SHOW) - 1),
  );
  const shown = visible.slice(pageIndex * SHOW, (pageIndex + 1) * SHOW);

  const run = (item: TodoItem) => {
    const a = item.action;
    if (a.type === "remind" || a.type === "payment")
      openEntry("payment", a.customerId);
    else if (a.type === "payout") openEntry("payout", a.supplierId);
    else if (a.type === "promise") setPromiseFor(a.customerId);
    else if (a.href === "/so#incoming") setShowIncoming(true);
    else if (a.href === "/so#ov-list-title" && onOpenList) onOpenList();
    else if (a.href.startsWith("/so#")) {
      document
        .getElementById(a.href.slice(4))
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else router.push(a.href);
  };
  const refresh = async () => {
    setRefreshing(true);
    setRefreshError("");
    try {
      setFresh(await api.getTodos(true));
    } catch {
      setRefreshError("Chưa cập nhật được. Bạn thử lại nhé.");
    } finally {
      setRefreshing(false);
    }
  };

  const promiseParty = customers.find((c) => c.id === promiseFor);

  return (
    <section
      className={"card td" + (compact ? " td-compact" : "")}
      aria-labelledby="td-title"
    >
      <header className="td-head">
        <h2 id="td-title">Hôm nay nên làm gì?</h2>
        <button
          type="button"
          className="td-refresh"
          onClick={() => void refresh()}
          disabled={refreshing || !data}
        >
          <RefreshCw
            size={18}
            aria-hidden="true"
            className={refreshing ? "spin" : ""}
          />
          {refreshing ? "Đang cập nhật…" : "Cập nhật"}
        </button>
      </header>

      {refreshError && <p role="alert">{refreshError}</p>}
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
          {!items.length ? (
            <div className="td-empty good">
              <Check size={22} aria-hidden="true" />
              <p>Hôm nay sổ gọn, không có việc gấp. Hẹn gặp lại ngày mai!</p>
            </div>
          ) : !visible.length ? (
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
                  done={showDone && done.length > 0}
                  canWrite={canWrite}
                  onRun={() => run(item)}
                  onDone={() => {
                    toggleDone(item.id);
                    setShowDone(false);
                  }}
                  onLater={() => later(item.id)}
                />
              ))}
            </ul>
          )}
          <div className="td-foot">
            {pageIndex > 0 && (
              <button
                type="button"
                className="td-link"
                onClick={() => setPage(pageIndex - 1)}
              >
                Việc trước
              </button>
            )}
            {(pageIndex + 1) * SHOW < visible.length && (
              <button
                type="button"
                className="td-link"
                onClick={() => setPage(pageIndex + 1)}
              >
                Xem việc tiếp theo
              </button>
            )}
            {done.length > 0 && (
              <button
                type="button"
                className="td-link"
                onClick={() => {
                  setShowDone(!showDone);
                  setPage(0);
                }}
              >
                {showDone ? "Xem việc cần làm" : "Xem việc đã làm xong"}
              </button>
            )}
            {snoozed.length > 0 && (
              <button type="button" className="td-link" onClick={unlater}>
                <Undo2 size={16} aria-hidden="true" /> Hiện lại {snoozed.length}{" "}
                việc để sau
              </button>
            )}
          </div>
        </>
      )}

      {showIncoming && (
        <Sheet
          title="Ghi nhận tiền khách đã chuyển"
          onClose={() => setShowIncoming(false)}
        >
          <div className="td-incoming">
            <Incoming />
          </div>
        </Sheet>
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
  const writes = ["payment", "remind", "payout", "promise"].includes(
    item.action.type,
  );
  return (
    <li
      className={`td-item ${item.priority} ${item.kind}${done ? " done" : ""}`}
    >
      <p className="td-item-title">{todoSentence(item)}</p>
      <div className="td-actions">
        {!done && (
          <>
            {(!writes || canWrite) && (
              <button type="button" className="primary" onClick={onRun}>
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
          </>
        )}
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
          {done ? "Làm lại" : "Xong"}
        </button>
      </div>
    </li>
  );
}
