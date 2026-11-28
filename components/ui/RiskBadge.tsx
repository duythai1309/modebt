import type { Risk } from '@/lib/contracts';
export function RiskBadge({ risk }: {
    risk: Risk;
}) { return risk.level === 'low' ? null : <span className={`badge ${risk.level}`}>{risk.level === 'high' ? 'Cần lưu ý' : 'Theo dõi'}</span>; }
