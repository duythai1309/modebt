"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { CalendarEvent, CustomerSummary } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad, ledgerChanged } from "@/lib/client/useLedgerLoad";
import { calendarToday, shiftDay } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { PromiseSheet } from "@/components/customer/PromiseSheet";
import { Sheet } from "@/components/ui/Sheet";
import { DueActions } from "./DueLists";

const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const asDate = (day: string) => new Date(day + "T12:00:00+07:00");
function monday(day: string) {
  return shiftDay(day, -((asDate(day).getUTCDay() + 6) % 7));
}
function monthMove(day: string, count: number) {
  const date = asDate(day);
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1),
  )
    .toISOString()
    .slice(0, 10);
}
function compact(amount: number) {
  return amount >= 1000000
    ? (Math.round(amount / 100000) / 10).toLocaleString("vi-VN") + "tr"
    : amount >= 1000
      ? Math.round(amount / 1000) + "k"
      : formatVnd(amount);
}
function dayTitle(date: string) {
  return asDate(date).toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
export function DueCalendar({ customers }: { customers: CustomerSummary[] }) {
  const today = calendarToday();
  const [cursor, setCursor] = useState(today);
  const [mode, setMode] = useState<"month" | "week" | "agenda">("month");
  const [filter, setFilter] = useState<"all" | "collect" | "pay">("all");
  const [sort, setSort] = useState("earliest");
  const [selected, setSelected] = useState<string>();
  const [focus, setFocus] = useState(today);
  const [create, setCreate] = useState(false);
  const [promiseOpen, setPromiseOpen] = useState(false);
  const restoreFocus = useRef(false);
  const [party, setParty] = useState("");
  const { canWrite } = useLedgerActions();
  const grid = useRef<HTMLDivElement>(null);
  const from =
    mode === "week" ? monday(cursor) : monday(cursor.slice(0, 8) + "01");
  const to = shiftDay(from, mode === "week" ? 6 : 41);
  const { data, error, refresh } = useLedgerLoad(
    useCallback(() => api.getCalendar(from, to), [from, to]),
  );
  const current = data?.from === from && data.to === to ? data : undefined;
  useEffect(() => {
    if (restoreFocus.current && current) {
      grid.current
        ?.querySelector<HTMLButtonElement>('[data-date="' + focus + '"]')
        ?.focus();
      restoreFocus.current = false;
    }
  }, [focus, current]);
  const visible = (e: CalendarEvent) => filter === "all" || e.kind === filter;
  const events = current?.events.filter(visible) ?? [];
  const due = events.filter(e => mode === "week" || e.date.slice(0, 7) === cursor.slice(0, 7)).sort((a, b) => {
    if (sort === "amount") return b.amount - a.amount || a.date.localeCompare(b.date);
    return sort === "latest" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
  });
  const overdue = [
    ...(current?.overdue.filter(visible) ?? []),
    ...events.filter((e) => e.status === "overdue"),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const dates = Array.from({ length: mode === "week" ? 7 : 42 }, (_, i) =>
    shiftDay(from, i),
  );
  const eligible = customers.filter((c) => c.balance > 0);
  const chosen = eligible.find((c) => c.id === (party || eligible[0]?.id));
  function change(count: number) {
    const next =
      mode === "week" ? shiftDay(cursor, count * 7) : monthMove(cursor, count);
    setCursor(next);
    setFocus(next);
  }
  function moveFocus(day: string, count: number) {
    const next = shiftDay(day, count);
    restoreFocus.current = true;
    setFocus(next);
    if (next < from || next > to) setCursor(next);
  }
  function agendaGroup(day: string, items: CalendarEvent[]) {
    return (
      <section key={day} className="r6-agenda-day">
        <h3>{dayTitle(day)}</h3>
        {items.map((e) => (
          <button
            data-kind={e.kind}
            key={e.id}
            className={"r6-agenda-event " + e.kind}
            onClick={() => setSelected(day)}
          >
            <span>
              {e.status === "overdue" ? "! Quá hạn · " : ""}
              {e.partyName}
            </span>
            <strong>{formatVnd(e.amount)}</strong>
            <span>{e.kind === "collect" ? "Khách hẹn trả" : "Cần trả"}</span>
          </button>
        ))}
      </section>
    );
  }
  const selectedEvents = selected
    ? [...(current?.overdue ?? []), ...(current?.events ?? [])].filter(
        (e) => e.date === selected && visible(e),
      )
    : [];
  const selectedTotals = selectedEvents.reduce(
    (sum, e) => ({ ...sum, [e.kind]: sum[e.kind] + e.amount }),
    { collect: 0, pay: 0 },
  );
  return (
    <section className="card r6-calendar" aria-label="Lịch thu trả">
      <header className="r6-calendar-heading">
        <div>
          <h2>Lịch thu / trả</h2>
          <p className="muted">Lời hẹn của khách và hạn trả tiền hàng</p>
        </div>
        <button
          disabled={!canWrite || !eligible.length}
          onClick={() => setCreate(true)}
        >
          Ghi lời hẹn
        </button>
      </header>
      <div className="r6-calendar-toolbar">
        <div className="r6-calendar-nav">
          <button
            aria-label={mode === "week" ? "Tuần trước" : "Tháng trước"}
            onClick={() => change(-1)}
          >
            ‹
          </button>
          <button
            onClick={() => {
              setCursor(today);
              setFocus(today);
            }}
          >
            Hôm nay
          </button>
          <button
            aria-label={mode === "week" ? "Tuần sau" : "Tháng sau"}
            onClick={() => change(1)}
          >
            ›
          </button>
        </div>
        <h3 aria-live="polite">
          {"Tháng " + Number(cursor.slice(5, 7)) + ", " + cursor.slice(0, 4)}
        </h3>
        <div className="r6-view-buttons" aria-label="Chế độ lịch">
          {(
            [
              ["month", "Tháng"],
              ["week", "Tuần"],
              ["agenda", "Lịch trình"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              className={key === "week" ? "r6-week-toggle" : ""}
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="r6-calendar-options">
        <div className="r6-filters" aria-label="Lọc lịch">
          {(
            [
              ["all", "Tất cả"],
              ["collect", "Chỉ thu"],
              ["pay", "Chỉ trả"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="r6-legend">
          <span className="collect">Khách hẹn trả</span>
          <span className="pay">Cần trả</span>
          <span className="debt">! Quá hạn</span>
        </p>
      </div>
      {error && (
        <div role="alert">
          {error}
          <button onClick={() => void refresh()}>Thử lại</button>
        </div>
      )}
      {!current && !error && <p role="status">Đang tải lịch…</p>}
      {current && (
        <>
          <div className="r6-calendar-totals">
            <span>
              Thu dự kiến{" "}
              <strong>
                {formatVnd(
                  current.events
                    .filter((e) => e.kind === "collect" && visible(e))
                    .reduce((s, e) => s + e.amount, 0),
                )}
              </strong>
            </span>
            <span>
              Cần trả{" "}
              <strong>
                {formatVnd(
                  current.events
                    .filter((e) => e.kind === "pay" && visible(e))
                    .reduce((s, e) => s + e.amount, 0),
                )}
              </strong>
            </span>
          </div>
          {mode !== "agenda" && overdue.length > 0 && (
            <button
              className="r6-overdue-summary"
              onClick={() => setMode("agenda")}
            >
              ! {overdue.length} khoản quá hạn · Xem lịch trình
            </button>
          )}
          {mode !== "agenda" ? (
            <div
              ref={grid}
              role="grid"
              aria-label={mode === "week" ? "Lịch tuần" : "Lịch tháng"}
              className={"r6-calendar-grid " + mode}
            >
              <div role="row" className="r6-calendar-weekdays">
                {weekdays.map((d) => (
                  <span role="columnheader" key={d}>
                    {d}
                  </span>
                ))}
              </div>
              {Array.from({ length: mode === "week" ? 1 : 6 }, (_, week) => (
                <div role="row" className="r6-calendar-week" key={week}>
                  {dates.slice(week * 7, week * 7 + 7).map((day) => {
                    const items = events.filter((e) => e.date === day);
                    return (
                      <div role="gridcell" key={day}>
                        <button
                          data-date={day}
                          className={
                            "r6-day " +
                            (day.slice(0, 7) !== cursor.slice(0, 7)
                              ? "outside"
                              : "")
                          }
                          aria-label={
                            dayTitle(day) + ", " + items.length + " sự kiện"
                          }
                          aria-current={day === today ? "date" : undefined}
                          tabIndex={
                            (
                              dates.includes(focus)
                                ? day === focus
                                : day === dates[0]
                            )
                              ? 0
                              : -1
                          }
                          onClick={() => setSelected(day)}
                          onKeyDown={(e) => {
                            const shift = (
                              {
                                ArrowLeft: -1,
                                ArrowRight: 1,
                                ArrowUp: -7,
                                ArrowDown: 7,
                              } as Record<string, number>
                            )[e.key];
                            if (shift) {
                              e.preventDefault();
                              moveFocus(day, shift);
                            }
                          }}
                        >
                          <span
                            className={
                              "r6-day-number " + (day === today ? "today" : "")
                            }
                          >
                            {Number(day.slice(-2))}
                          </span>
                          <span className="r6-day-events">
                            {(mode === "week" ? items : items.slice(0, 2)).map(
                              (item) => (
                                <span
                                  key={item.id}
                                  data-kind={item.kind}
                                  data-event-date={item.date}
                                  className={
                                    "r6-event " +
                                    item.kind +
                                    " " +
                                    (item.status === "overdue" ? "overdue" : "")
                                  }
                                  title={
                                    item.partyName +
                                    " · " +
                                    formatVnd(item.amount)
                                  }
                                >
                                  <span className="r6-chip-copy">
                                    <span className="r6-event-name">
                                      {item.status === "overdue" ? "! " : ""}
                                      {item.partyName}
                                    </span>
                                    <strong>{compact(item.amount)}</strong>
                                  </span>
                                </span>
                              ),
                            )}
                          </span>
                          {mode === "month" && items.length > 2 && (
                            <span className="r6-more">
                              +{items.length - 2}
                              <span className="r6-event-copy"> khác</span>
                            </span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div className="r6-agenda">
              {overdue.length > 0 && (
                <section className="r6-overdue">
                  <h3>Quá hạn</h3>
                  {[...new Set(overdue.map((e) => e.date))].map((day) =>
                    agendaGroup(
                      day,
                      overdue.filter((e) => e.date === day),
                    ),
                  )}
                </section>
              )}
              {[
                ...new Set(
                  events
                    .filter((e) => e.status !== "overdue")
                    .map((e) => e.date),
                ),
              ].map((day) =>
                agendaGroup(
                  day,
                  events.filter(
                    (e) => e.date === day && e.status !== "overdue",
                  ),
                ),
              )}
            </div>
          )}
          {mode !== "agenda" && due.length > 0 && (
            <section className="calendar-due">
              <header className="row"><h3>Các khoản đến hạn</h3>
                <label>Sắp xếp theo <select value={sort} onChange={e => setSort(e.target.value)}>
                  <option value="earliest">Ngày gần nhất</option><option value="amount">Số tiền cao nhất</option><option value="latest">Ngày xa nhất</option>
                </select></label>
              </header>
              <div className="calendar-due-scroll" tabIndex={0} aria-label="Danh sách khoản đến hạn" role="region">
                {due.map(e => <button className="calendar-due-item" key={e.id} onClick={() => setSelected(e.date)}>
                  <time dateTime={e.date}>{e.date.slice(8)}/{e.date.slice(5,7)}</time><span>{e.partyName}</span>
                  <strong className={e.kind === "collect" ? "positive" : "payable"}>{e.kind === "collect" ? "Thu" : "Trả"} {formatVnd(e.amount)}</strong>
                </button>)}
              </div>
            </section>
          )}
          {!events.length && (
            <div className="r6-calendar-empty">
              <p>Chưa có lời hẹn hay hạn trả nào trong tháng này</p>
              <button
                disabled={!canWrite || !eligible.length}
                onClick={() => setCreate(true)}
              >
                Ghi lời hẹn
              </button>
            </div>
          )}
        </>
      )}
      {selected && (
        <Sheet
          title={dayTitle(selected)}
          onClose={() => setSelected(undefined)}
        >
          <div className="r6-calendar-totals">
            <span>
              Tổng thu <strong>{formatVnd(selectedTotals.collect)}</strong>
            </span>
            <span>
              Tổng trả <strong>{formatVnd(selectedTotals.pay)}</strong>
            </span>
          </div>
          {!selectedEvents.length && (
            <p>Chưa có khoản thu hoặc trả trong ngày này theo bộ lọc.</p>
          )}
          {selectedEvents.map((e) => (
            <article className="card" key={e.id}>
              <p className={e.kind === "collect" ? "positive" : "payable"}>
                {e.kind === "collect" ? "Khách hẹn trả" : "Cần trả"}
                {e.status === "overdue" ? " · ! Quá hạn" : ""}
              </p>
              <Link
                className="r6-party-name"
                href={
                  (e.kind === "collect" ? "/customers/" : "/suppliers/") +
                  e.partyId
                }
              >
                {e.partyName}
              </Link>
              <strong>{formatVnd(e.amount)}</strong>
              <DueActions kind={e.kind} partyId={e.partyId} />
            </article>
          ))}
        </Sheet>
      )}
      {create && (
        <Sheet title="Chọn khách ghi lời hẹn" onClose={() => setCreate(false)}>
          <label>
            Khách hàng
            <select
              value={chosen?.id ?? ""}
              onChange={(e) => setParty(e.target.value)}
            >
              {eligible.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {chosen && (
            <button
              className="primary"
              onClick={() => {
                setCreate(false);
                setParty(chosen.id);
                setPromiseOpen(true);
              }}
            >
              Tiếp tục
            </button>
          )}
        </Sheet>
      )}
      {promiseOpen && chosen && (
        <PromiseSheet
          id={chosen.id}
          balance={chosen.balance}
          onClose={() => setPromiseOpen(false)}
          onSaved={() => {
            ledgerChanged();
            void refresh();
          }}
        />
      )}
    </section>
  );
}
