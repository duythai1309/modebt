import { formatVnd } from '@/lib/core/format';
export function Amount({ value }: {
    value: number;
}) { return <span className={value > 0 ? 'debt' : 'positive'}>{formatVnd(value)}</span>; }
