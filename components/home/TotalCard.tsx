import type { CustomerSummary } from '@/lib/contracts';
import { formatVnd } from '@/lib/core/format';
export function TotalCard({ customers }: {
    customers: CustomerSummary[];
}) { return <section className="card total"><p>Đang cho nợ</p><div className="big debt">{formatVnd(customers.reduce((s, c) => s + Math.max(0, c.balance), 0))}</div><p className="muted">{customers.filter(c => c.balance > 0).length} khách còn nợ · {customers.filter(c => c.risk.level === 'high').length} khách cần lưu ý</p></section>; }
