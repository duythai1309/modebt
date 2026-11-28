"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  BookOpenCheck,
  BookUser,
  ChartNoAxesCombined,
  Mic,
  Settings2,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { LedgerActionsProvider } from "./LedgerActions";
import { useLedgerActions } from "@/lib/client/LedgerContext";

function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const publicPage = path.startsWith("/s/") || path === "/login";
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const update = () =>
      document.documentElement.style.setProperty(
        "--tab-height",
        `${navRef.current?.getBoundingClientRect().height ?? 0}px`,
      );
    update();
    const observer = new ResizeObserver(update);
    if (navRef.current) observer.observe(navRef.current);
    return () => observer.disconnect();
  }, [publicPage]);
  const { openQuick } = useLedgerActions();
  return (
    <div className="app-frame">
      <header className="brand">
        <Link href="/" aria-label="Sổ Nợ">
          <BookOpenCheck size={25} aria-hidden="true" />
          <strong>Sổ Nợ</strong>
        </Link>
        <span>
          <ShieldCheck size={18} aria-hidden="true" /> Sổ riêng của bạn
        </span>
      </header>
      <main>
        {children}
        <footer className="disclaimer" data-testid="disclaimer">
          Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo
        </footer>
      </main>
      {!publicPage && (
        <nav ref={navRef} aria-label="Điều hướng chính">
          <Link
            href="/"
            className={path === "/" ? "active" : ""}
            aria-current={path === "/" ? "page" : undefined}
          >
            <BookUser aria-hidden="true" size={22} />
            Sổ nợ
          </Link>
          <Link
            href="/reports"
            className={path === "/reports" ? "active" : ""}
            aria-current={path === "/reports" ? "page" : undefined}
          >
            <ChartNoAxesCombined aria-hidden="true" size={22} />
            Báo cáo
          </Link>
          <button className="quick-tab" onClick={openQuick}>
            <span>
              <Mic size={27} aria-hidden="true" />
            </span>
            Ghi nhanh
          </button>
          <Link href="/#khach-hang">
            <UsersRound aria-hidden="true" size={22} />
            Khách hàng
          </Link>
          <Link
            href="/settings"
            className={path === "/settings" ? "active" : ""}
            aria-current={path === "/settings" ? "page" : undefined}
          >
            <Settings2 aria-hidden="true" size={22} />
            Cài đặt
          </Link>
        </nav>
      )}
    </div>
  );
}
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <LedgerActionsProvider>
      <Shell>{children}</Shell>
    </LedgerActionsProvider>
  );
}
