import Link from "next/link";
import { BellRing } from "lucide-react";
import { collectionPriority, type LedgerDetail } from "@/lib/client/collection";
import { formatVnd } from "@/lib/core/format";
export function CollectToday({ details }: { details: LedgerDetail[] }) {
  const rows = collectionPriority(details);
  if (!rows.length) return null;
  return (
    <section className="card collect-today" data-testid="collect-today">
      <h2>Cần thu hôm nay</h2>
      <p className="muted">Một lời nhắc đúng lúc, nhẹ lòng cả hai.</p>
      {rows.map(({ customer: c, reason }) => (
        <div className="collection-row" key={c.id}>
          <Link href={`/customers/${c.id}`}>
            <strong>{c.name}</strong>
            <span className="muted">{reason}</span>
            <span className="debt">{formatVnd(c.balance)}</span>
          </Link>
          <Link
            className="button soft-button"
            aria-label={`Nhắc ${c.name}`}
            href={`/customers/${c.id}/remind`}
          >
            <BellRing size={18} aria-hidden="true" />
            Nhắc
          </Link>
        </div>
      ))}
    </section>
  );
}
