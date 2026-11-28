import { formatVnd } from '@/lib/core/format';
export function MoneyInput({ value, onChange }: {
    value: number;
    onChange: (v: number) => void;
}) { return <div><label>Số tiền<input aria-label="Số tiền" className="money-input" inputMode="numeric" value={value ? formatVnd(value).slice(0, -1) : ''} onChange={e => onChange(Math.min(10000000000, Number(e.target.value.replace(/\D/g, ''))))}/></label><div className="chips">{[10, 20, 50, 100].map(n => <button type="button" key={n} onClick={() => onChange(Math.min(10000000000, value + n * 1000))}>+{n}k</button>)}</div></div>; }
