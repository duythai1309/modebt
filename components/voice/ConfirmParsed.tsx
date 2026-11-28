import { useState } from 'react';
import { CreateCustomer, CreateEntry, type ParseEntryResponse, type Entry } from '@/lib/contracts';
import { api } from '@/lib/client/api';
import { Sheet } from '@/components/ui/Sheet';
import { MoneyInput } from '@/components/ui/MoneyInput';
export function ConfirmParsed({ result, onClose, onSaved }: {
    result: ParseEntryResponse;
    onClose: () => void;
    onSaved: (e: Entry, name: string) => void;
}) { const { parsed, candidates, warnings } = result; const [customer, setCustomer] = useState(candidates[0]?.id ?? 'new'); const [name, setName] = useState(parsed.customerName ?? ''); const [kind, setKind] = useState(parsed.kind); const [amount, setAmount] = useState(parsed.amount ?? 0); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); return <Sheet title="Kiểm tra trước khi ghi" onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try {
    CreateEntry.omit({customerId:true}).parse({kind,amount,items:parsed.items,source:'voice'});
    let id = customer;
    let savedName = candidates.find(c => c.id === id)?.name ?? name;
    if (id === 'new') {
        const c = await api.createCustomer(CreateCustomer.parse({ name }));
        id = c.id;
        savedName = c.name;
    }
    const entry = await api.createEntry(CreateEntry.parse({ customerId: id, kind, amount, items: parsed.items, source: 'voice' }));
    onSaved(entry, savedName);
    onClose();
}
catch (e) {
    setError((e as Error).name==='ZodError'?'Bạn kiểm tra tên khách, số tiền và món hàng nhé.':(e as Error).message);
}
finally {
    setBusy(false);
} }}><label>Khách hàng<select value={customer} onChange={e => setCustomer(e.target.value)}>{candidates.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="new">Tạo khách mới: {name || 'điền tên bên dưới'}</option></select></label>{customer === 'new' && <label>Tên khách mới<input required maxLength={60} value={name} onChange={e => setName(e.target.value)}/></label>}<div className="chips"><button type="button" aria-pressed={kind === 'credit'} onClick={() => setKind('credit')}>Nợ</button><button type="button" aria-pressed={kind === 'payment'} onClick={() => setKind('payment')}>Trả</button></div><MoneyInput value={amount} onChange={setAmount}/>{parsed.items.map((item, i) => <p key={i}>{item.qty} × {item.name}</p>)}{warnings.map(w => <p className="warning" key={w}>{w}</p>)}<p className="muted">Chỉ ghi vào sổ khi bạn bấm Lưu.</p>{error && <p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy || amount <= 0}>Lưu</button></form></Sheet>; }
