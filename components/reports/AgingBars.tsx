import type { Aging } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
export function AgingBars({ aging }: { aging: Aging }) {
  const total = aging.d0_7 + aging.d8_30 + aging.d31plus;
  return (
    <section className="card">
      <h2>Chưa thu theo thời gian</h2>
      {(
        [
          ["d0_7", "0–7 ngày"],
          ["d8_30", "8–30 ngày"],
          ["d31plus", "Trên 30 ngày"],
        ] as const
      ).map(([key, label]) => (
        <div key={key}>
          <div className="row">
            <span>{label}</span>
            <strong>{formatVnd(aging[key])}</strong>
          </div>
          <div
            className="bar"
            role="meter"
            aria-label={label}
            aria-valuenow={aging[key]}
            aria-valuemin={0}
            aria-valuemax={total || 1}
          >
            <span
              style={{
                width: `${total ? (aging[key] / total) * 100 : 0}%`,
                background: key === "d31plus" ? "var(--orange)" : undefined,
              }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}
