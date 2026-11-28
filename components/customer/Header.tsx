import { Phone, ShieldAlert } from "lucide-react";
import type { CustomerSummary } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { initials } from "@/components/home/CustomerList";
export function Header({ customer: c }: { customer: CustomerSummary }) {
  return (
    <section className="hero customer-hero">
      <div className="row">
        <div className="customer-identity">
          <span className="avatar large" aria-hidden="true">
            {initials(c.name)}
          </span>
          <div>
            <h1>{c.name}</h1>
            {c.phone && (
              <a className="phone-link" href={`tel:${c.phone}`}>
                <Phone size={17} aria-hidden="true" />
                {c.phone}
              </a>
            )}
          </div>
        </div>
        <RiskBadge risk={c.risk} />
      </div>
      <p className="total-label">
        {c.balance < 0
          ? "Tiệm đang giữ dư"
          : c.balance === 0
            ? "Đã trả hết"
            : "Còn chưa thu"}
      </p>
      <div className="big" data-testid="balance">
        {formatVnd(c.balance)}
      </div>
      {c.risk.level !== "low" && (
        <p className="risk-explanation">
          <ShieldAlert size={18} aria-hidden="true" />
          {c.risk.explanation}
        </p>
      )}
      {c.note && <p className="hero-meta">{c.note}</p>}
    </section>
  );
}
