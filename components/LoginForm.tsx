"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/client/auth';
export function LoginForm() { const router = useRouter(); const [email, setEmail] = useState(''); const [token, setToken] = useState(''); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); if (process.env.NEXT_PUBLIC_MOCK === '1')
    return <button className="primary" onClick={() => router.replace('/')}>Vào bản thử</button>; return <form className="stack" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); try {
    const { error } = sent ? await auth().auth.verifyOtp({ email, token, type: 'email' }) : await auth().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error)
        throw error;
    if (sent)
        router.replace('/');
    else
        setSent(true);
}
catch {
    setError(sent ? 'Mã không đúng hoặc đã hết hạn' : 'Chưa gửi được mã. Bạn kiểm tra email và thử lại.');
}
finally {
    setBusy(false);
} }}><label>Email<input type="email" required value={email} disabled={sent} onChange={e => setEmail(e.target.value)}/></label>{sent && <label>Mã xác nhận 6 số<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={token} onChange={e => setToken(e.target.value)}/></label>}{error && <p role="alert" className="error">{error}</p>}<button disabled={busy} className="primary">{busy ? 'Đang xử lý…' : sent ? 'Vào sổ nợ' : 'Gửi mã xác nhận'}</button>{sent && <button type="button" onClick={() => { setSent(false); setToken(''); }}>Đổi email / gửi lại mã</button>}</form>; }
