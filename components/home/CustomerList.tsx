import Link from "next/link";
import type { Aging, CustomerSummary } from "@/lib/contracts";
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
import { DebtAgeBar } from "./DebtAgeBar";
export function CustomerList({
  customers,
  agingById = {},
}: {
  customers: CustomerSummary[];
  agingById?: Record<string, Aging>;
}) {
  return (
    <div className="customer-list" data-testid="customer-list">
      {customers.map((c) => (
        <Link
          className="customer-row customer-card"
          href={`/customers/${c.id}`}
          data-testid={`customer-${c.id}`}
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
            {c.balance > 0 && agingById[c.id] && (
              <DebtAgeBar aging={agingById[c.id]} />
            )}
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
