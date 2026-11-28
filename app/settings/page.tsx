"use client";
import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { UpdateShop } from '@/lib/contracts';
import { api } from '@/lib/client/api';
import { auth } from '@/lib/client/auth';
import { BANKS } from '@/lib/client/banks';
import { useLoad } from '@/lib/client/useLoad';
export default function Page() { const { data, error } = useLoad(useCallback(() => api.getShop(), [])); const [status, setStatus] = useState(''); const [busy, setBusy] = useState(false); const router = useRouter(); return <><p className="eyebrow">TIỆM CỦA BẠN</p><h1>Cài đặt</h1>{error && <p className="error" role="alert">{error}</p>}{data ? <form className="card stack" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const parsed = UpdateShop.safeParse({ name: f.get('name'), bankBin: f.get('bank') || null, bankAccount: f.get('account') || null, bankAccountName: f.get('owner') || null }); if (!parsed.success) {
    setStatus('Bạn kiểm tra lại tên tiệm và số tài khoản (4–19 ký tự) nhé.');
    return;
} setBusy(true); try {
    await api.updateShop(parsed.data);
    setStatus('Đã lưu cài đặt');
}
catch (e) {
    setStatus((e as Error).message);
}
finally {
    setBusy(false);
} }}><label>Tên tiệm<input name="name" defaultValue={data.name} required maxLength={60}/></label><h2>Tài khoản nhận tiền</h2><p className="muted">Thông tin này hiện cùng mã QR trong sổ khách.</p><label>Ngân hàng<select name="bank" defaultValue={data.bankBin ?? ''}><option value="">Chưa chọn ngân hàng</option>{BANKS.map(b => <option key={b.bin} value={b.bin}>{b.short}</option>)}</select></label><label>Số tài khoản<input name="account" inputMode="numeric" defaultValue={data.bankAccount ?? ''} maxLength={19}/></label><label>Tên chủ tài khoản<input name="owner" defaultValue={data.bankAccountName ?? ''} maxLength={50} onChange={e => { e.target.value = e.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toUpperCase(); }}/></label><p className="muted">Viết IN HOA, không dấu, đúng như ngân hàng.</p><button className="primary" disabled={busy}>Lưu cài đặt</button><p role="status">{status}</p></form> : !error && <div className="skeleton">Đang tải cài đặt…</div>}<button disabled={busy} onClick={async () => { setBusy(true); try {
    if (process.env.NEXT_PUBLIC_MOCK !== '1') {
        const { error } = await auth().auth.signOut();
        if (error)
            throw error;
    }
    router.replace('/login');
}
catch {
    setStatus('Chưa đăng xuất được. Bạn thử lại nhé.');
}
finally {
    setBusy(false);
} }}>Đăng xuất</button></>; }
