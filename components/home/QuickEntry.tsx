"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ParseEntryResponse, Entry } from '@/lib/contracts';
import { api } from '@/lib/client/api';
import { formatVnd } from '@/lib/core/format';
import { useSpeech } from '@/components/voice/useSpeech';
import { ConfirmParsed } from '@/components/voice/ConfirmParsed';
export function QuickEntry() { const speech = useSpeech(); const router = useRouter(); const [text, setText] = useState(''); const [result, setResult] = useState<ParseEntryResponse>(); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [saved, setSaved] = useState<{
    entry: Entry;
    name: string;
}>(); const current = speech.listening ? speech.transcript : text || speech.transcript; return <section className="card"><h2>Ghi nhanh</h2><p className="muted">Kể một câu, ghi một khoản.</p><form onSubmit={async (e) => { e.preventDefault(); speech.stop(); setBusy(true); setError(''); try {
    setResult(await api.parseEntry(current));
}
catch (e) {
    setError((e as Error).message);
}
finally {
    setBusy(false);
} }}><input aria-label="Lời ghi nhanh" maxLength={500} placeholder="Chị Lan lấy hàng 85k" value={current} onChange={e => setText(e.target.value)}/><div className="actions">{speech.supported && <button type="button" aria-pressed={speech.listening} onClick={() => speech.listening ? speech.stop() : speech.start()}>{speech.listening ? '■ Dừng nghe' : '● Nói để ghi'}</button>}<button className="primary" disabled={busy || !current.trim()}>{busy ? 'Đang đọc…' : 'Kiểm tra khoản ghi'}</button></div></form>{speech.listening && <p role="status">Đang nghe tiếng Việt…</p>}{(error || speech.error) && <p className="error" role="alert">{error || speech.error}</p>}{saved && <div className="notice" role="status">Đã ghi {formatVnd(saved.entry.amount)} cho {saved.name}<div className="actions"><button onClick={async () => { try {
    await api.voidEntry(saved.entry.id, { reason: 'Hoàn tác' });
    setSaved(undefined);
    router.refresh();
    window.dispatchEvent(new Event('ledger-updated'));
}
catch (e) {
    setError((e as Error).message);
} }}>Hoàn tác</button><button onClick={() => router.push(`/customers/${saved.entry.customerId}`)}>Mở sổ khách</button></div></div>}{result && <ConfirmParsed result={result} onClose={() => setResult(undefined)} onSaved={(entry, name) => { setSaved({ entry, name }); setText(''); window.dispatchEvent(new Event('ledger-updated')); }}/>}</section>; }
