"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export function AppShell({ children }: {
    children: React.ReactNode;
}) { const path = usePathname(); const publicPage = path.startsWith('/s/') || path === '/login'; return <><div className="brand"><Link href="/">▤ Sổ Nợ</Link><span>Ghi rõ ràng · Bán an tâm</span></div><main>{children}</main>{!publicPage && <nav aria-label="Điều hướng chính">{[['/', 'Sổ nợ'], ['/reports', 'Báo cáo'], ['/settings', 'Cài đặt']].map(([href, label]) => <Link key={href} className={path === href ? 'active' : ''} href={href}>{label}</Link>)}</nav>}</>; }
