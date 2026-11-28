"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Tone } from "@/lib/contracts";
import { BankSetupHint } from "@/components/BankSetupHint";
import { api } from "@/lib/client/api";
import { useLoad } from "@/lib/client/useLoad";
import { ToneTabs } from "./ToneTabs";
import { SendButtons } from "./SendButtons";
export function ReminderComposer({ id }: { id: string }) {
  const [tone, setTone] = useState<Tone>("gentle");
  const [message, setMessage] = useState("");
  const [usedAi, setUsedAi] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const shop = useLoad(useCallback(() => api.getShop(), []));
  const detail = useLoad(useCallback(() => api.getCustomer(id), [id]));
  useEffect(() => {
    let active = true;
    api
      .draftReminder(id, tone)
      .then((r) => {
        if (active) {
          setMessage(r.message);
          setUsedAi(r.usedAi);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [id, tone]);
  return (
    <>
      <Link className="back" href={`/customers/${id}`}>
        ← Về sổ khách
      </Link>
      <h1>Nhắc {detail.data?.customer.name ?? "khách"}</h1>
      <p className="muted">Một lời nhắc khéo, giữ tình quen.</p>
      {detail.data?.customer.risk.level === "high" && (
        <p className="notice" data-testid="tone-suggestion">
          Khoản này cần lưu ý. Bạn có thể chọn giọng “Rõ ràng” để nhắc cụ thể
          hơn.
        </p>
      )}
      {shop.data && (!shop.data.bankBin || !shop.data.bankAccount) && (
        <BankSetupHint />
      )}
      <ToneTabs
        value={tone}
        onChange={(t) => {
          if (t !== tone) {
            setTone(t);
            setLoading(true);
            setError("");
          }
        }}
      />
      {loading ? (
        <div className="skeleton" role="status">
          Đang soạn lời nhắc…
        </div>
      ) : (
        <div className="chat-preview">
          <span className="chat-caption">TIỆM NHẮN KHÁCH QUEN</span>
          <label>
            Lời nhắc
            <textarea
              aria-label="Lời nhắc"
              rows={5}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
        </div>
      )}
      {usedAi && <p className="muted">Do AI soạn, bạn có thể sửa</p>}
      {(error || detail.error) && (
        <p className="error" role="alert">
          {error || detail.error}
        </p>
      )}
      <SendButtons
        id={id}
        phone={detail.data?.customer.phone ?? null}
        customerName={detail.data?.customer.name ?? "khách"}
        tone={tone}
        message={message}
        disabled={loading || !!error || !detail.data}
      />
    </>
  );
}
