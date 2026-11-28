import type { Aging } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
export function DebtAgeBar({ aging: a }: { aging: Aging }) {
  const total = a.d0_7 + a.d8_30 + a.d31plus;
  if (total <= 0) return null;
  return (
    <div
      className="debt-age-bar"
      role="img"
      aria-label={`Thời gian chưa thu: 0–7 ngày ${formatVnd(a.d0_7)}, 8–30 ngày ${formatVnd(a.d8_30)}, trên 30 ngày ${formatVnd(a.d31plus)}`}
    >
      {[a.d0_7, a.d8_30, a.d31plus].map((v, i) => (
        <span key={i} style={{ width: `${(v / total) * 100}%` }} />
      ))}
    </div>
  );
}
