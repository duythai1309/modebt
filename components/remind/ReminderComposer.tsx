"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { Tone } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerLoad } from "@/lib/client/useLedgerLoad";
import { useLastReminder, lastReminderLabel } from "@/lib/client/reminders";
import { formatVnd } from "@/lib/core/format";
import { initials, contactReason } from "@/lib/client/display";
import { ToneTabs } from "./ToneTabs";
import { SendButtons } from "./SendButtons";
import { BankSetupHint } from "@/components/BankSetupHint";
import "@/components/sme/polish.css";
export function ReminderComposer({ id }: { id: string }) {
  const [tone, setTone] = useState<Tone>("gentle");
  const [edited, setEdited] = useState<{ tone: Tone; value: string }>();
  const last = useLastReminder(id);
  const data = useLedgerLoad(
    useCallback(async () => {
      const [detail, shop] = await Promise.all([
        api.getCustomer(id),
        api.getShop(),
      ]);
      if (detail.customer.role !== "customer")
        throw Error("Chỉ khách hàng có lời nhắc thanh toán.");
      const draft = await api.draftReminder(id, tone);
      return { ...detail, shop, draft, tone };
    }, [id, tone]),
  );
  const ready = data.data?.tone === tone;
  const message =
    edited?.tone === tone
      ? edited.value
      : ready
        ? (data.data?.draft.message ?? "")
        : "";
  if (data.error)
    return (
      <div className="page-content">
        <p className="error" role="alert">
          {data.error}
        </p>
      </div>
    );
  const c = data.data?.customer;
  return (
    <>
      <header className="page-header">
        <div className="row">
          <Link
            className="icon-button button"
            href={`/customers/${id}`}
            aria-label="Về sổ khách"
          >
            <ChevronLeft size={20} />
          </Link>
          <div>
            <h1>Nhắc {c?.name ?? "khách hàng"}</h1>
            <p>
              Chưa thu {formatVnd(c?.balance ?? 0)}
              {c ? ` · ${contactReason(c)}` : ""}
            </p>
          </div>
        </div>
      </header>
      <div className="remind-layout">
        <section className="card composer-card">
          <h3>Kiểm tra trước khi nhắc</h3>
          <ToneTabs
            value={tone}
            onChange={(t) => {
              setTone(t);
              setEdited(undefined);
            }}
          />
          {c?.risk.level === "high" && (
            <p className="warning" data-testid="tone-suggestion">
              {contactReason(c)}. Bạn có thể thử giọng “Rõ ràng”.
            </p>
          )}
          {data.data &&
            (!data.data.shop.bankBin || !data.data.shop.bankAccount) && (
              <BankSetupHint />
            )}
          <label>
            Lời nhắc
            {ready ? (
              <textarea
                aria-label="Lời nhắc"
                rows={5}
                maxLength={1000}
                value={message}
                onChange={(e) => setEdited({ tone, value: e.target.value })}
              />
            ) : (
              <span className="skeleton" role="status">
                Đang soạn lời nhắc…
              </span>
            )}
          </label>
          {data.data?.draft.usedAi && (
            <p className="muted">AI soạn, bạn sửa được</p>
          )}
          <p className="muted">
            Số tiền trong tin do sổ tính. Link xem sổ có mã thanh toán MoMo điền
            sẵn {formatVnd(c?.balance ?? 0)}.
          </p>
          <SendButtons
            id={id}
            phone={c?.phone ?? null}
            customerName={c?.name ?? "quý khách"}
            tone={tone}
            message={message}
            disabled={!ready}
          />
          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
            <h3>Lịch sử liên hệ</h3>
            <p className="muted">
              {last
                ? lastReminderLabel(last)
                : "Chưa ghi nhận lần nhắc nào trên trình duyệt này."}
            </p>
          </div>
        </section>
        <section className="phone-preview" aria-label="Nội dung khách sẽ nhận">
          <strong className="muted">Nội dung khách sẽ nhận</strong>
          <div className="phone-frame">
            <div className="phone-bar">
              <span className="avatar">
                {initials(data.data?.shop.name ?? "Modebt")}
              </span>
              {data.data?.shop.name ?? "Cửa hàng"}
            </div>
            <div className="phone-body">
              <p className="chat-bubble">
                {message.replace(/https?:\/\/\S+/g, "").trim()}
              </p>
              <div className="chat-link">
                <strong>Sổ của {c?.name ?? "khách hàng"}</strong>
                <p>
                  Cần thanh toán {formatVnd(c?.balance ?? 0)} · Quét mã bằng
                  MoMo để thanh toán
                </p>
              </div>
            </div>
          </div>
          <NextUp currentId={id} />
        </section>
      </div>
    </>
  );
}

/** Queue of the next customers worth reminding, riskiest first. */
function NextUp({ currentId }: { currentId: string }) {
  const list = useLedgerLoad(
    useCallback(() => api.listCustomers({ sort: "risk" }), []),
  );
  const next = (list.data ?? [])
    .filter((c) => c.id !== currentId && c.balance > 0)
    .sort((a, b) => b.risk.score - a.risk.score || b.balance - a.balance)
    .slice(0, 5);
  if (!next.length) return null;
  return (
    <nav className="card remind-next" aria-label="Nhắc tiếp">
      <strong>Nhắc tiếp ai?</strong>
      <ul>
        {next.map((c) => (
          <li key={c.id}>
            <Link href={`/customers/${c.id}/remind`}>
              <span className="avatar" aria-hidden="true">
                {initials(c.name)}
              </span>
              <span>
                <b>{c.name}</b>
                <small>{contactReason(c)}</small>
              </span>
              <b className="remind-next-amt">{formatVnd(c.balance)}</b>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
