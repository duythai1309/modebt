"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UsersRound,
  Truck,
  Bell,
  ChartNoAxesCombined,
  Settings2,
  Plus,
} from "lucide-react";
import { LedgerActionsProvider } from "./LedgerActions";
import { Logo } from "./Logo";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { api } from "@/lib/client/api";
export const DISCLAIMER =
  "Ý tưởng dự thi MoMo Techday · Không phải sản phẩm chính thức của MoMo";
function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const publicPage = path.startsWith("/s/");
  const { openEntry, openReminder, canWrite } = useLedgerActions();
  const shop = useLedgerLoad(
    useCallback(
      () => (publicPage ? Promise.resolve(null) : api.getShop()),
      [publicPage],
    ),
  );
  const [menu, setMenu] = useState(false);
  const search = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        target.closest("input,textarea,select,[contenteditable=true]") ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        openEntry("credit");
      }
      if (e.key === "/") {
        const field = document.querySelector<HTMLInputElement>(
          "[data-search-parties]",
        );
        if (field) {
          e.preventDefault();
          field.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [openEntry]);
  const active = (href: string) =>
    href === "/so"
      ? path === "/so"
      : href === "/customers"
        ? path.startsWith(href) && !path.includes("/remind")
        : path.startsWith(href);
  const links = [
    { href: "/so", label: "Tổng quan", icon: LayoutDashboard },
    { href: "/customers", label: "Khách hàng", icon: UsersRound },
    { href: "/suppliers", label: "Nhà cung cấp", icon: Truck },
    { href: "/reminders", label: "Nhắc thanh toán", icon: Bell },
    { href: "/reports", label: "Báo cáo", icon: ChartNoAxesCombined },
    { href: "/cashflow", label: "Dòng tiền", icon: ChartNoAxesCombined },
    { href: "/ask", label: "Hỏi nhập hàng", icon: Bell },
    { href: "/import", label: "Nhập từ ảnh", icon: Plus },
    { href: "/settings", label: "Cài đặt", icon: Settings2 },
  ];
  function navigation() {
    return (
      <>
        {canWrite && (
          <button
            className="primary new-entry"
            onClick={() => {
              setMenu(false);
              if (search.current) search.current.open = false;
              openEntry("credit");
            }}
          >
            <Plus size={18} aria-hidden="true" />
            Ghi khoản mới<kbd>N</kbd>
          </button>
        )}
        <nav aria-label="Menu Modebt">
          {links.map(({ href, label, icon: Icon }) =>
            href === "/reminders" ? (
              <button
                className={path.includes("/remind") ? "active" : ""}
                key={href}
                onClick={() => {
                  setMenu(false);
                  if (search.current) search.current.open = false;
                  openReminder();
                }}
              >
                <Icon size={20} aria-hidden="true" />
                {label}
              </button>
            ) : (
              <Link
                key={href}
                href={href}
                aria-current={active(href) ? "page" : undefined}
                className={active(href) ? "active" : ""}
                onClick={() => {
                  setMenu(false);
                  if (search.current) search.current.open = false;
                }}
              >
                <Icon size={20} aria-hidden="true" />
                {label}
              </Link>
            ),
          )}
        </nav>
      </>
    );
  }
  if (publicPage)
    return (
      <div className="public-workspace">
        <main>{children}</main>
        <footer data-testid="disclaimer">
          <Logo />
          {DISCLAIMER}
        </footer>
      </div>
    );
  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-inner">
          <Link href="/so" aria-label="Modebt">
            <Logo />
          </Link>
          <div className="shop-card">
            <strong>{shop.data?.name ?? "Sổ mới"}</strong>
            <span>Sổ riêng trên trình duyệt này</span>
          </div>
          {navigation()}
        </div>
      </aside>
      <details
        className="compact-menu"
        ref={search}
        open={menu}
        onToggle={(e) => setMenu(e.currentTarget.open)}
      >
        <summary>
          <Logo />
          <span>Menu</span>
        </summary>
        <div className="compact-links">{navigation()}</div>
      </details>
      <main className="app-main">{children}</main>
      <footer data-testid="disclaimer">{DISCLAIMER}</footer>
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
