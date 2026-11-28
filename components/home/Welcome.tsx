"use client";
import { useState } from "react";

export function Welcome({
  onStart,
  onDemo,
}: {
  onStart: () => void;
  onDemo: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="welcome card">
      <div className="ledger-art" aria-hidden="true">
        <span>📒</span>
        <i>✓</i>
      </div>
      <p className="eyebrow">SỔ NHỎ · AN TÂM LỚN</p>
      <h1>
        Bán hàng quen,
        <br />
        ghi chưa thu nhẹ tênh.
      </h1>
      <p className="muted">
        Một cuốn sổ riêng cho tiệm bạn.
        <br />
        Mở là dùng, không cần tài khoản.
      </p>
      <div className="stack">
        <button className="primary" disabled={busy} onClick={onStart}>
          Bắt đầu sổ mới
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onDemo();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Đang chuẩn bị sổ mẫu…" : "Xem thử với dữ liệu mẫu"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="muted welcome-note">
        Sổ được giữ trên phiên trình duyệt này.
        <br />
        Hãy dùng cùng trình duyệt để mở lại nhé.
      </p>
    </section>
  );
}
