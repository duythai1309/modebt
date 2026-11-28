"use client";
import { useEffect, useRef } from 'react';
export function Sheet({ title, onClose, children }: {
    title: string;
    onClose: () => void;
    children: React.ReactNode;
}) { const ref = useRef<HTMLDialogElement>(null); useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []); return <dialog ref={ref} onCancel={onClose} onClick={e => { if (e.target === e.currentTarget)
    onClose(); }}><section className="sheet"><header className="row"><h2>{title}</h2><button type="button" aria-label="Đóng" onClick={onClose}>✕</button></header>{children}</section></dialog>; }
