"use client";
import { useCallback, useEffect, useState } from 'react';
export function useLoad<T>(load: () => Promise<T>) { const [data, setData] = useState<T>(); const [error, setError] = useState(''); const refresh = useCallback(async () => { try {
    const value = await load();
    setData(value);
    setError('');
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Không tải được dữ liệu');
} }, [load]); useEffect(() => { let active = true; load().then(d => { if (active) {
    setData(d);
    setError('');
} }).catch(e => { if (active)
    setError(e.message); }); return () => { active = false; }; }, [load]); return { data, error, refresh, setData }; }
