import type { CustomerSummary } from '@/lib/contracts';
import { Amount } from '@/components/ui/Amount';
import { RiskBadge } from '@/components/ui/RiskBadge';
export function Header({ customer: c }: {
    customer: CustomerSummary;
}) { return <><h1>{c.name}</h1>{c.phone && <a className="back" href={`tel:${c.phone}`}>Gọi {c.phone}</a>}<section className="card total"><p>{c.balance < 0 ? 'Tiệm đang giữ dư' : c.balance === 0 ? 'Đã trả hết' : 'Còn nợ'}</p><div className="big" data-testid="balance"><Amount value={c.balance}/></div><RiskBadge risk={c.risk}/>{c.risk.level !== 'low' && <p className="muted">{c.risk.explanation}</p>}</section>{c.note && <p>{c.note}</p>}</>; }
