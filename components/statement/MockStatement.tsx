"use client";
import { useCallback } from 'react';
import { mock } from '@/lib/client/mock';
import { useLoad } from '@/lib/client/useLoad';
import { StatementView } from './StatementView';
export function MockStatement({ token }: {
    token: string;
}) { const { data, error } = useLoad(useCallback(() => mock.getStatement(token), [token])); if (error)
    return <section className="card"><h1>Link không còn hiệu lực</h1><p>Bạn nhờ tiệm gửi lại link xem sổ mới nhé.</p></section>; return data ? <StatementView statement={data}/> : <div className="skeleton">Đang mở sổ…</div>; }
