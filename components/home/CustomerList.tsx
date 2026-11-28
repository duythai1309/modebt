import Link from "next/link";
import type { CustomerSummary } from "@/lib/contracts";
import { Amount } from "@/components/ui/Amount";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { formatDay } from "@/lib/core/format";
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
}
export function CustomerList({ customers }: { customers: CustomerSummary[] }) {
  return (
    <div className="customer-list">
      {customers.map((c) => (
        <Link
          className="customer-row customer-card"
          href={`/customers/${c.id}`}
          key={c.id}
        >
          <span className="avatar" aria-hidden="true">
            {initials(c.name)}
          </span>
          <div className="customer-name">
            <strong>{c.name}</strong>
            <div className="muted">
              {c.oldestUnpaidAt
                ? `từ ${formatDay(c.oldestUnpaidAt)}`
                : "Chưa còn khoản nợ"}
            </div>
          </div>
          <div className="right">
            <strong>
              {c.balance === 0 ? (
                <span className="positive">Đã trả hết</span>
              ) : (
                <Amount value={c.balance} />
              )}
            </strong>
            <div>
              <RiskBadge risk={c.risk} />
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
