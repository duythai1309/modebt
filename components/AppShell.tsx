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
  Wallet,
  Sparkles,
  ScanLine,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { LedgerActionsProvider } from "./LedgerActions";
import { Logo } from "./Logo";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { ensureSession } from "@/lib/client/session";
import { ensureDevDemo } from "@/lib/client/auto-demo";
import { api } from "@/lib/client/api";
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
  // Sidebar can be folded to an icon rail; remembered per browser.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read the saved choice once after hydration
      setCollapsed(localStorage.getItem("modebt-sidebar") === "collapsed");
    } catch {}
  }, []);
  const toggleSidebar = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem("modebt-sidebar", c ? "open" : "collapsed");
      } catch {}
      return !c;
    });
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
    { href: "/cashflow", label: "Dòng tiền", icon: Wallet },
    { href: "/ask", label: "Hỏi AI", icon: Sparkles },
    { href: "/import", label: "Nhập từ ảnh", icon: ScanLine },
    { href: "/settings", label: "Cài đặt", icon: Settings2 },
  ];
  function navigation() {
    return (
      <>
        {canWrite && (
          <button
            className="primary new-entry"
            title={collapsed ? "Ghi khoản mới (N)" : undefined}
            aria-label={collapsed ? "Ghi khoản mới" : undefined}
            onClick={() => {
              setMenu(false);
              if (search.current) search.current.open = false;
              openEntry("credit");
            }}
          >
            <Plus size={18} aria-hidden="true" />
            <span className="nav-label">Ghi khoản mới</span>
            <kbd className="nav-label">N</kbd>
          </button>
        )}
        <nav aria-label="Menu Modebt">
          {links.map(({ href, label, icon: Icon }) =>
            href === "/reminders" ? (
              <button
                className={path.includes("/remind") ? "active" : ""}
                key={href}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                onClick={() => {
                  setMenu(false);
                  if (search.current) search.current.open = false;
                  openReminder();
                }}
              >
                <Icon size={20} aria-hidden="true" />
                <span className="nav-label">{label}</span>
              </button>
            ) : (
              <Link
                key={href}
                href={href}
                aria-current={active(href) ? "page" : undefined}
                className={active(href) ? "active" : ""}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                onClick={() => {
                  setMenu(false);
                  if (search.current) search.current.open = false;
                }}
              >
                <Icon size={20} aria-hidden="true" />
                <span className="nav-label">{label}</span>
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
        <footer>
          <Logo />
        </footer>
      </div>
    );
  return (
    <div className={collapsed ? "workspace sidebar-collapsed" : "workspace"}>
      <aside className="sidebar">
        <div className="sidebar-inner">
          <div className="sidebar-top">
            <Link href="/so" aria-label="Modebt">
              <Logo />
            </Link>
            <button
              type="button"
              className="sidebar-toggle"
              onClick={toggleSidebar}
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
              title={collapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            >
              {collapsed ? (
                <PanelLeftOpen size={20} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={20} aria-hidden="true" />
              )}
            </button>
          </div>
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
    </div>
  );
}
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [demoError, setDemoError] = useState("");
  const autoDemo =
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_MOCK !== "1" &&
    !path.startsWith("/s/") &&
    path !== "/login" &&
    !path.startsWith("/auth/");
  useEffect(() => {
    if (!autoDemo) return;
    let active = true;
    void ensureSession()
      .then((session) => ensureDevDemo(session.user.id))
      .then(() => {
        if (active) setDemoError("");
      })
      .catch((error) => {
        if (active)
          setDemoError(
            error instanceof Error
              ? error.message
              : "Chưa tạo được dữ liệu mẫu.",
          );
      });
    return () => {
      active = false;
    };
  }, [path, autoDemo]);
  return (
    <LedgerActionsProvider>
      <Shell>
        {autoDemo && demoError && (
          <p className="error" role="alert">
            Chưa tạo được dữ liệu mẫu · {demoError}
          </p>
        )}
        {children}
      </Shell>
    </LedgerActionsProvider>
  );
}
