"use client";
import { useEffect, useState } from "react";
import { auth } from "@/lib/client/auth";
export function PhoneAccount() {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_MOCK === "1") return;
    let active = true;
    void Promise.resolve()
      .then(() => auth().auth.getSession())
      .then(({ data, error }) => {
        if (error) throw error;
        if (active)
          setPhone(String(data.session?.user.user_metadata.modebt_phone ?? ""));
      })
      .catch(() => {
        if (active) setError("Chưa đọc được tài khoản. Bạn thử tải lại trang.");
      });
    return () => {
      active = false;
    };
  }, []);
  if (process.env.NEXT_PUBLIC_MOCK === "1") return null;
  return (
    <section className="card stack">
      <h2>Tài khoản</h2>
      <p>{phone || "Số điện thoại đã liên kết"}</p>
      <p className="muted">
        Dùng cùng số điện thoại để mở cùng một sổ trên web và điện thoại. Ai
        biết số này đều có thể truy cập sổ.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button
        className="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const result = await auth().auth.signOut({ scope: "local" });
            if (result.error) throw result.error;
            window.location.assign(
              new URL("/login", window.location.origin).href,
            );
          } catch {
            setError("Chưa đăng xuất được. Bạn thử lại nhé.");
            setBusy(false);
          }
        }}
      >
        {busy ? "Đang đăng xuất…" : "Đăng xuất"}
      </button>
    </section>
  );
}
