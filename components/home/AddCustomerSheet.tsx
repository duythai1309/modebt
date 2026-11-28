import { useState } from 'react';
import { CreateCustomer } from '@/lib/contracts';
import { api } from '@/lib/client/api';
import { Sheet } from '@/components/ui/Sheet';
export function AddCustomerSheet({ onClose, onSaved }: {
    onClose: () => void;
    onSaved: () => void;
}) { const [error, setError] = useState(''); const [busy, setBusy] = useState(false); return <Sheet title="Khách mới" onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const f = new FormData(e.currentTarget); const parsed = CreateCustomer.safeParse({ name: f.get('name'), phone: f.get('phone') || null, note: f.get('note') || null }); if (!parsed.success) {
    setError('Bạn điền tên khách; số điện thoại cần 10 số, bắt đầu bằng 0.');
    setBusy(false);
    return;
} try {
    await api.createCustomer(parsed.data);
    onSaved();
    onClose();
}
catch (e) {
    setError((e as Error).message);
}
finally {
    setBusy(false);
} }}><label>Tên khách<input name="name" required maxLength={60} autoFocus placeholder="Ví dụ: Chị Mai"/></label><label>Số điện thoại (không bắt buộc)<input name="phone" type="tel" pattern="0[0-9]{9}" placeholder="0901234567"/></label><label>Ghi chú<input name="note" maxLength={200}/></label>{error && <p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>Lưu khách</button></form></Sheet>; }
