"use client";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { CalendarEvent, CalendarResponse } from "@/lib/contracts";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { partyPath } from "@/lib/client/display";
import { formatVnd } from "@/lib/core/format";
import "./money.css";
import "./daypop.css";

/** Các khoản của một ngày, khớp cách tính của biểu đồ dòng tiền:
 *  khoản trả quá hạn được dồn vào hôm nay. */
export function dayEvents(
  calendar: CalendarResponse,
  date: string,
  today: string,
): CalendarEvent[] {
  const own = calendar.events.filter((e) => e.date === date && e.amount > 0);
  if (date !== today) return own;
  const overduePay = calendar.overdue.filter(
    (e) => e.kind === "pay" && e.amount > 0,
  );
  return [...overduePay, ...own];
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function status(e: CalendarEvent): [string, string] {
  if (e.status === "overdue")
    return ["od", e.kind === "collect" ? "Quá hẹn" : "Quá hạn"];
  if (e.status === "today") return ["today", "Đến hạn hôm nay"];
  return e.kind === "collect" ? ["promise", "Hẹn trả"] : ["due", "Đến hạn"];
}

/**
 * Chi tiết một ngày trên lịch dòng tiền, kiểu Google Calendar: popover neo vào
 * ô ngày trên màn rộng, bottom sheet trên điện thoại. Dialog modal (focus nằm
 * trong hộp), đóng bằng Esc hoặc bấm ra ngoài.
 */
export function DayEventsPopover({
  title,
  label,
  events,
  anchor,
  focusBack,
  onClose,
}: {
  title: string;
  /** Nhãn hộp thoại; mặc định "Các khoản ngày <title>". */
  label?: string;
  events: CalendarEvent[];
  anchor: HTMLElement | null;
  /** Phần tử nhận lại focus khi đóng (mặc định: anchor). */
  focusBack?: HTMLElement;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { openEntry, canWrite } = useLedgerActions();
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => {
      d?.close();
      // Trả focus về ô ngày đã mở popover.
      const back = focusBack ?? anchor;
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [anchor, focusBack]);

  // Neo popover cạnh ô ngày (bên phải, không đủ chỗ thì bên trái), trong màn hình.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d || !anchor) return;
    const place = () => {
      const a = anchor.getBoundingClientRect();
      const w = d.offsetWidth;
      const h = d.offsetHeight;
      const m = 12;
      let x = a.right + 8;
      if (x + w > innerWidth - m) x = a.left - 8 - w;
      x = Math.min(Math.max(m, x), innerWidth - w - m);
      const y = Math.min(Math.max(m, a.top), innerHeight - h - m);
      setPos({ x, y });
    };
    place();
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => {
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
    };
  }, [anchor, events.length]);

  const collect = events
    .filter((e) => e.kind === "collect")
    .reduce((s, e) => s + e.amount, 0);
  const pay = events
    .filter((e) => e.kind === "pay")
    .reduce((s, e) => s + e.amount, 0);

  return (
    <dialog
      ref={ref}
      className="rp-daypop"
      aria-label={label ?? "Các khoản ngày " + title}
      data-testid="day-popover"
      style={
        pos
          ? ({
              "--pop-x": pos.x + "px",
              "--pop-y": pos.y + "px",
            } as React.CSSProperties)
          : undefined
      }
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section>
        <div className="rp-daypop-handle" aria-hidden="true" />
        <header>
          <div>
            <h3 id={id}>{title}</h3>
            <p>
              {collect > 0 && (
                <span className="rp-dp-in">Thu +{formatVnd(collect)}</span>
              )}
              {pay > 0 && (
                <span className="rp-dp-out">Trả −{formatVnd(pay)}</span>
              )}
            </p>
          </div>
          <button
            type="button"
            className="rp-daypop-close"
            aria-label="Đóng"
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <ul>
          {events.map((e) => {
            const [cls, label] = status(e);
            const role = e.kind === "collect" ? "customer" : "supplier";
            return (
              <li key={e.id + e.date} className={"rp-dp-" + e.kind}>
                <i aria-hidden="true" />
                <div className="rp-dp-main">
                  <Link
                    href={partyPath(role, e.partyId)}
                    className="rp-dp-name"
                    onClick={onClose}
                  >
                    {e.partyName}
                  </Link>
                  <small>
                    {e.kind === "collect"
                      ? "Khách hẹn trả"
                      : "Trả nhà cung cấp"}
                    {" · "}
                    <span className={"rp-dp-status " + cls}>
                      {label}
                      {e.status === "overdue" ? " " + ddmm(e.date) : ""}
                    </span>
                  </small>
                </div>
                <b className="rp-dp-amt">
                  {e.kind === "collect" ? "+" : "−"}
                  {formatVnd(e.amount)}
                </b>
                {canWrite && (
                  <button
                    type="button"
                    className="rp-dp-act"
                    aria-label={
                      (e.kind === "collect" ? "Nhận tiền từ " : "Đã trả ") +
                      e.partyName
                    }
                    onClick={() => {
                      onClose();
                      openEntry(
                        e.kind === "collect" ? "payment" : "payout",
                        e.partyId,
                      );
                    }}
                  >
                    {e.kind === "collect" ? "Nhận tiền" : "Đã trả"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </dialog>
  );
}
