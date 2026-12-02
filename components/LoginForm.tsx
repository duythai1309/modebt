"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  sendEmailLogin,
  safeLoginNext,
  type EmailLoginResult,
} from "@/lib/core/email-login";
import { auth } from "@/lib/client/auth";

// Email sign-in. Supabase's default email (no custom SMTP) contains a sign-in link, so the link is the main path.
// The 6-digit code field is kept for when a custom SMTP template includes {{ .Token }}.
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeLoginNext(params.get("next"));
  const linkError = params.get("error") === "link";
  const [flow, setFlow] = useState<EmailLoginResult | null>(null);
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
          if (sent) {
            const { error } = await auth().auth.verifyOtp({
              email,
              token,
              type: flow?.verificationType ?? "email",
            });
            if (error) throw error;
          } else
            setFlow(
              await sendEmailLogin(
                auth().auth,
                email,
                `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
              ),
            );
          if (sent) router.replace(next);
          else setSent(true);
        } catch (e) {
          setError(
            !sent && e instanceof Error
              ? e.message
              : sent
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
      {flow && (
        <p role="status" className="muted">
          {flow.notice}
        </p>
      )}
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
