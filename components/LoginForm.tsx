"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { loginWithPhone } from "@/lib/client/phone-login";
export function LoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (process.env.NEXT_PUBLIC_MOCK === "1")
    return (
      <button className="primary" onClick={() => router.replace("/so")}>
        Vào bản thử
      </button>
    );
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          await loginWithPhone(phone);
          // Full navigation clears all account-scoped client data, including sheets
          // and the AI conversation, after setSession has written the SSR cookies.
          window.location.assign(
            window.location.pathname === "/login"
              ? "/so"
              : window.location.href,
          );
        } catch (e) {
          setError(
            e instanceof Error
              ? e.message
              : "Chưa đăng nhập được. Bạn thử lại nhé.",
          );
          setBusy(false);
        }
      }}
    >
      <label htmlFor="modebt-phone">
        Số điện thoại
        <input
          id="modebt-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0912 345 678"
          maxLength={64}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          disabled={busy}
          aria-describedby="phone-warning phone-preserve"
        />
      </label>
      <p id="phone-warning" className="muted">
        Không có OTP hay mật khẩu. Ai biết số điện thoại này đều có thể truy cập
        sổ.
      </p>
      <p id="phone-preserve" className="muted">
        Khi liên kết số lần đầu, sổ hiện tại được giữ lại. Nếu số đã có tài
        khoản, bạn mở sổ của số đó; hai sổ không tự trộn.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? "Đang mở sổ…" : "Tiếp tục bằng số điện thoại"}
      </button>
    </form>
  );
}
