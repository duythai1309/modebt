"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { auth } from "@/lib/client/auth";

// Email sign-in. Supabase's default email (no custom SMTP) contains a sign-in link, so the link is the main path.
// The 6-digit code field is kept for when a custom SMTP template includes {{ .Token }}.
export function LoginForm() {
  const router = useRouter();
  const linkError = useSearchParams().get("error") === "link";
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    linkError
      ? "Link đăng nhập đã hết hạn hoặc mở ở trình duyệt khác. Bạn gửi lại link nhé."
      : "",
  );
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
        setBusy(true);
        setError("");
        try {
          const { error } = sent
            ? await auth().auth.verifyOtp({ email, token, type: "email" })
            : await auth().auth.signInWithOtp({
                email,
                options: {
                  shouldCreateUser: true,
                  emailRedirectTo: `${window.location.origin}/auth/callback`,
                },
              });
          if (error) throw error;
          if (sent) router.replace("/so");
          else setSent(true);
        } catch {
          setError(
            sent
              ? "Mã không đúng hoặc đã hết hạn"
              : "Chưa gửi được email. Bạn kiểm tra địa chỉ và thử lại sau ít phút.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Email
        <input
          type="email"
          required
          value={email}
          disabled={sent}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      {sent && (
        <p className="muted">
          Đã gửi email tới {email}. Mở email trên{" "}
          <strong>trình duyệt này</strong> và bấm link đăng nhập. Nếu email có
          mã 6 số, bạn nhập mã bên dưới.
        </p>
      )}
      {sent && (
        <label>
          Mã xác nhận (nếu có)
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!sent && (
        <button disabled={busy} className="primary">
          {busy ? "Đang gửi…" : "Gửi link đăng nhập"}
        </button>
      )}
      {sent && token.length === 6 && (
        <button disabled={busy} className="primary">
          {busy ? "Đang xử lý…" : "Vào sổ chưa thu"}
        </button>
      )}
      {sent && (
        <button
          type="button"
          onClick={() => {
            setSent(false);
            setToken("");
          }}
        >
          Đổi email / gửi lại
        </button>
      )}
    </form>
  );
}
