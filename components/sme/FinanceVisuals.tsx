"use client";
import { useState } from "react";
import type { CashflowDay } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";

export const shortDate = (date: string) =>
  date.slice(8, 10) + "/" + date.slice(5, 7);

export function MoneyInput({
  name,
  initialValue,
  value,
  onChange,
  required = true,
}: {
  name?: string;
  initialValue?: number;
  value?: number | null;
  onChange?: (value: number | null) => void;
  required?: boolean;
}) {
  const [draft, setDraft] = useState<number | null>(initialValue ?? null);
  const amount = value === undefined ? draft : value;
  return (
    <span className="r3-money-input">
      {name && <input type="hidden" name={name} value={amount ?? ""} />}
      <input
        type="text"
        inputMode="numeric"
        required={required}
        value={
          amount === null ? "" : new Intl.NumberFormat("vi-VN").format(amount)
        }
        onChange={(event) => {
          const digits = event.target.value.replace(/[^0-9]/g, "");
          const next = digits ? Number(digits) : null;
          if (
            next !== null &&
            (!Number.isSafeInteger(next) || next > 10_000_000_000)
          )
            return;
          setDraft(next);
          onChange?.(next);
        }}
      />
      <span aria-hidden="true">đ</span>
    </span>
  );
}

export function CashflowChart({ days }: { days: CashflowDay[] }) {
  const maximum = Math.max(
    1,
    ...days.flatMap((day) => [day.inflow, day.outflow]),
  );
  return (
    <div className="r3-chart">
      <div className="r3-chart-legend">
        <span>
          <i className="r3-dot in" />
          Dự kiến thu
        </span>
        <span>
          <i className="r3-dot out" />
          Cần trả
        </span>
      </div>
      <div
        className="r3-chart-scroll"
        tabIndex={0}
        aria-label="Biểu đồ dòng tiền 14 ngày, cuộn ngang để xem đủ ngày"
      >
        <div className="r3-chart-bars">
          {days.map((day) => (
            <div className="r3-chart-day" key={day.date}>
              <div
                className="r3-chart-pair"
                title={
                  shortDate(day.date) +
                  " · Dự kiến thu " +
                  formatVnd(day.inflow) +
                  " · Cần trả " +
                  formatVnd(day.outflow)
                }
              >
                <span
                  className="in"
                  style={{ height: Math.max(2, (day.inflow / maximum) * 150) }}
                />
                <span
                  className="out"
                  style={{ height: Math.max(2, (day.outflow / maximum) * 150) }}
                />
              </div>
              <span>{shortDate(day.date)}</span>
            </div>
          ))}
        </div>
      </div>
      <details className="r3-chart-details">
        <summary>Xem số tiền từng ngày</summary>
        {days.map((day) => (
          <div className="r3-value-row" key={day.date}>
            <span>{shortDate(day.date)}</span>
            <span>
              Thu {formatVnd(day.inflow)} · Trả {formatVnd(day.outflow)}
            </span>
          </div>
        ))}
      </details>
    </div>
  );
}
