import { useState } from 'react';
import { CreateEntry, type EntryKind, type Entry, type Item } from '@/lib/contracts';
import { api } from '@/lib/client/api';
import { formatVnd } from '@/lib/core/format';
import { Sheet } from '@/components/ui/Sheet';
import { MoneyInput } from '@/components/ui/MoneyInput';
export function EntrySheet({ id, kind, balance, onClose, onSaved }: {
    id: string;
    kind: EntryKind;
    balance: number;
    onClose: () => void;
    onSaved: (entry: Entry) => void;
}) { const [amount, setAmount] = useState(0); const [items, setItems] = useState<Item[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [localNow] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)); return <Sheet title={kind === 'credit' ? 'Ghi nợ' : 'Nhận tiền'} onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const parsed = CreateEntry.safeParse({ customerId: id, kind, amount, items, note: f.get('note') || null, occurredAt: new Date(String(f.get('date'))).toISOString(), source: 'manual' }); if (!parsed.success) {
    setError('Bạn kiểm tra số tiền, món hàng và thời điểm nhé.');
    return;
} setBusy(true); try {
    onSaved(await api.createEntry(parsed.data));
    onClose();
}
catch (e) {
    setError((e as Error).message);
}
finally {
    setBusy(false);
} }}><MoneyInput value={amount} onChange={setAmount}/>{kind === 'payment' && balance > 0 && <button type="button" onClick={() => setAmount(balance)}>Trả hết {formatVnd(balance)}</button>}{kind === 'credit' && <><h3>Món hàng (không bắt buộc)</h3>{items.map((item, i) => <fieldset className="stack" key={i}><label>Tên món<input required value={item.name} maxLength={80} onChange={e => setItems(items.map((v, j) => j === i ? { ...v, name: e.target.value } : v))}/></label><label>Số lượng<input required type="number" min="0.01" max="10000" step="any" value={item.qty} onChange={e => setItems(items.map((v, j) => j === i ? { ...v, qty: Number(e.target.value) } : v))}/></label><label>Đơn giá (không bắt buộc)<input inputMode="numeric" value={item.unitPrice ?? ''} onChange={e => setItems(items.map((v, j) => j === i ? { ...v, unitPrice: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : undefined } : v))}/></label><button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))}>Bỏ món</button></fieldset>)}<button type="button" disabled={items.length >= 50} onClick={() => setItems([...items, { name: '', qty: 1 }])}>+ Thêm món</button></>}<label>Ghi chú<input name="note" maxLength={200}/></label><label>Thời điểm<input name="date" type="datetime-local" defaultValue={localNow} required/></label>{error && <p role="alert" className="error">{error}</p>}<button className={kind === 'credit' ? 'orange' : 'primary'} disabled={busy || amount <= 0}>Lưu {kind === 'credit' ? 'ghi nợ' : 'nhận tiền'}</button></form></Sheet>; }
