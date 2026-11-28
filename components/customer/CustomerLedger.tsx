"use client";
import { useCallback, useState } from 'react';
import Link from 'next/link';
import type { Entry, EntryKind } from '@/lib/contracts';
import { api } from '@/lib/client/api';
import { useLoad } from '@/lib/client/useLoad';
import { formatVnd, formatDay } from '@/lib/core/format';
import { Header } from './Header';
import { Timeline } from './Timeline';
import { EntrySheet } from './EntrySheet';
import { VoidSheet } from './VoidSheet';
import { PromiseSheet } from './PromiseSheet';
import { ShareLinkButton } from './ShareLinkButton';
export function CustomerLedger({ id }: {
    id: string;
}) { const { data, error, refresh, setData } = useLoad(useCallback(() => api.getCustomer(id), [id])); const [kind, setKind] = useState<EntryKind>(); const [voided, setVoided] = useState<Entry>(); const [promise, setPromise] = useState(false); if (error)
    return <p className="error" role="alert">{error}</p>; if (!data)
    return <div className="skeleton">Đang mở sổ khách…</div>; return <><Link className="back" href="/">← Danh sách khách</Link><Header customer={data.customer}/><div className="actions"><button className="orange" onClick={() => setKind('credit')}>Ghi nợ</button><button className="primary" onClick={() => setKind('payment')}>Nhận tiền</button><Link className="button" href={`/customers/${id}/remind`}>Nhắc</Link><button onClick={() => setPromise(true)}>Hẹn trả</button></div>{data.promises.map(p => <p className="notice" key={p.id}>Hẹn {formatDay(p.dueDate)}: {formatVnd(p.amount)} · {p.status === 'open' ? 'Đang chờ' : p.status === 'kept' ? 'Đã giữ hẹn' : 'Đã lỡ hẹn'}</p>)}<Timeline entries={data.entries} onSelect={setVoided}/><ShareLinkButton id={id}/>{kind && <EntrySheet id={id} kind={kind} balance={data.customer.balance} onClose={() => setKind(undefined)} onSaved={entry => { setData({ ...data, entries: [entry, ...data.entries], customer: { ...data.customer, balance: data.customer.balance + (entry.kind === 'credit' ? entry.amount : -entry.amount) } }); void refresh(); }}/>}{voided && <VoidSheet entry={voided} onClose={() => setVoided(undefined)} onSaved={() => void refresh()}/>} {promise && <PromiseSheet id={id} balance={data.customer.balance} onClose={() => setPromise(false)} onSaved={() => void refresh()}/>}</>; }
