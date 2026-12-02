"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  formatPhone,
  phoneFromEmail,
  phoneLoginNotice,
  safeLoginNext,
  type PhoneLoginResult,
} from "@/lib/core/phone-login";

async function postPhone(phone: string): Promise<PhoneLoginResult> {
  const r = await fetch("/api/session/phone", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Chưa kết nối được. Bạn thử lại nhé.");
  return data;
}

/** Same phone number on phone and computer = same ledger and chat history. Demo: no OTP. */
export function PhoneLogin({ onDone }: { onDone: (r: PhoneLoginResult) => void }) {
  const [phone, setPhone] = useState("");
  const [current, setCurrent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/session", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => active && setCurrent(phoneFromEmail(v?.email)))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          onDone(await postPhone(phone));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Chưa kết nối được.");
          setBusy(false);
        }
      }}
    >
      {current && (
        <p role="status" className="muted">
          Đang dùng sổ của số <strong>{formatPhone(current)}</strong>.
        </p>
      )}
      <label>
        Số điện thoại
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="0912 345 678"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </label>
      <p className="muted">
        Nhập cùng một số trên điện thoại và máy tính để xem chung sổ và lịch sử
        trò chuyện.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button disabled={busy || !phone.trim()} className="primary">
        {busy ? "Đang mở sổ…" : current ? "Đổi số" : "Vào sổ"}
      </button>
    </form>
  );
}

export function LoginForm() {
  const router = useRouter();
  const next = safeLoginNext(useSearchParams().get("next"));
  if (process.env.NEXT_PUBLIC_MOCK === "1")
    return (
      <button className="primary" onClick={() => router.replace("/so")}>
        Vào bản thử
      </button>
    );
  // Full navigation so every cached ledger view reloads under the new account.
  return <PhoneLogin onDone={() => window.location.assign(next)} />;
}

export function PhoneLinkCard() {
  const [notice, setNotice] = useState("");
  if (process.env.NEXT_PUBLIC_MOCK === "1") return null;
  return (
    <section className="card">
      <h2>Dùng chung sổ với điện thoại</h2>
      {notice ? (
        <p role="status">{notice}</p>
      ) : (
        <PhoneLogin
          onDone={(r) => {
            setNotice(phoneLoginNotice(r));
            if (r.mode !== "same") setTimeout(() => window.location.reload(), 1200);
          }}
        />
      )}
    </section>
  );
}
