"use client";

import { Logo } from "./Logo";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ensureSession } from "@/lib/client/session";

function PrivateSession({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"pending" | "ready" | "error">("pending");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    ensureSession()
      .then(() => {
        if (active) setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (state === "ready") return children;
  return (
    <main className="session-screen">
      <div className="card empty">
        <div className="ledger-art">
          <Logo />
        </div>
        <h1>{state === "error" ? "Chưa mở được sổ" : "Đang mở sổ của bạn…"}</h1>
        {state === "error" ? (
          <>
            <p role="alert">Bạn kiểm tra kết nối rồi thử lại nhé.</p>
            <button
              className="primary"
              onClick={() => {
                setState("pending");
                setAttempt((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </>
        ) : (
          <p className="muted" role="status">
            Một chút thôi, sổ riêng của bạn đang sẵn sàng.
          </p>
        )}
      </div>
    </main>
  );
}

export function SessionGate({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  // A customer's public statement never requires an owner session.
  if (
    process.env.NEXT_PUBLIC_MOCK === "1" ||
    path.startsWith("/s/") ||
    path === "/login" ||
    path.startsWith("/auth/")
  )
    return children;
  return <PrivateSession>{children}</PrivateSession>;
}
