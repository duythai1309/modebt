"use client";
import { Fragment, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { usePathname } from "next/navigation";
import { auth } from "@/lib/client/auth";
import { hasPhone } from "@/lib/phone";
import { Logo } from "./Logo";
import { LoginForm } from "./LoginForm";
function PrivateSession({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    phase: "pending" | "ready" | "phone" | "error";
    id?: string;
  }>({ phase: "pending" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let changed = false;
    let unsubscribe = () => {};
    const apply = (session: Session | null) => {
      if (active)
        setState({
          phase:
            hasPhone(session?.user) && !session?.user.is_anonymous
              ? "ready"
              : "phone",
          id: session?.user.id,
        });
    };
    void Promise.resolve()
      .then(async () => {
        if (!active) return;
        const client = auth();
        const {
          data: { subscription },
        } = client.auth.onAuthStateChange((_event, session) => {
          changed = true;
          apply(session);
        });
        unsubscribe = () => subscription.unsubscribe();
        const { data, error } = await client.auth.getSession();
        if (!active || changed) return;
        if (error) setState({ phase: "error" });
        else apply(data.session);
      })
      .catch(() => {
        if (active) setState({ phase: "error" });
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [attempt]);
  if (state.phase === "ready")
    return <Fragment key={state.id}>{children}</Fragment>;
  return (
    <main className="session-screen">
      <section className="card stack" style={{ width: "100%", maxWidth: 480 }}>
        <Logo />
        <h1>
          {state.phase === "phone"
            ? "Mở sổ bằng số điện thoại"
            : state.phase === "error"
              ? "Chưa mở được sổ"
              : "Đang mở sổ của bạn…"}
        </h1>
        {state.phase === "phone" ? (
          <LoginForm />
        ) : state.phase === "error" ? (
          <>
            <p role="alert">Bạn kiểm tra kết nối rồi thử lại nhé.</p>
            <button
              className="primary"
              onClick={() => {
                setState({ phase: "pending" });
                setAttempt((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </>
        ) : (
          <p role="status" className="muted">
            Đang kiểm tra phiên hiện tại.
          </p>
        )}
      </section>
    </main>
  );
}
export function SessionGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (
    process.env.NEXT_PUBLIC_MOCK === "1" ||
    path.startsWith("/s/") ||
    path === "/login" ||
    path.startsWith("/auth/")
  )
    return children;
  return <PrivateSession>{children}</PrivateSession>;
}
