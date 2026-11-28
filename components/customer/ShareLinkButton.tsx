import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/client/api';
export function ShareLinkButton({ id }: {
    id: string;
}) { const [link, setLink] = useState<{
    token: string;
    url: string;
}>(); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); async function run(action: () => Promise<void>) { setBusy(true); try {
    await action();
}
catch {
    setMessage('Chưa thực hiện được. Bạn thử lại nhé.');
}
finally {
    setBusy(false);
} } return <section className="card"><h2>Cho khách cùng xem sổ</h2><p className="muted">Ai có link đều xem được sổ này. Bạn có thể thu hồi bất cứ lúc nào.</p>{link && <p style={{ overflowWrap: 'anywhere' }}><Link className="back" href={link.url}>{link.url}</Link></p>}<div className="actions"><button disabled={busy} onClick={() => run(async () => { const l = link ?? await api.getShareLink(id); setLink(l); await navigator.clipboard.writeText(l.url); setMessage('Đã chép link xem sổ'); })}>{link ? 'Sao chép link' : 'Lấy link xem sổ'}</button>{link && <button disabled={busy} onClick={() => { if (window.confirm('Thu hồi link? Khách sẽ không xem được qua link này nữa.'))
    void run(async () => { await api.revokeShareLink(link.token); setLink(undefined); setMessage('Đã thu hồi link'); }); }}>Thu hồi link</button>}</div><p role="status">{message}</p></section>; }
