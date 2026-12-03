"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send, MessageCircle, Plus } from "lucide-react";
import type { ChatMessage, ChatResponse } from "@/lib/contracts";
import { CHAT_QUESTIONS } from "@/lib/core/shop-chat";
import { round3 } from "@/lib/client/round3";
import { api } from "@/lib/client/api";
import { formatVnd } from "@/lib/core/format";
import { FinanceOfferCard } from "./FinanceOfferCard";
import { AskBuyCard } from "./AskBuyCard";
type Turn = ChatMessage & { response?: ChatResponse };
export function ChatPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState<ChatMessage[]>();
  const [figures, setFigures] = useState<{
    cash: number;
    due: number;
    outstanding: number;
  }>();
  const [contextError, setContextError] = useState("");
  const generation = useRef(0);
  const messagesBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    Promise.all([round3.cash(), api.getReports()])
      .then(([cash, reports]) =>
        setFigures({
          cash: cash.total,
          due: reports.dueWithin7Days,
          outstanding: reports.totalOutstanding,
        }),
      )
      .catch(() => setContextError("Chưa tải được số liệu tổng quan."));
  }, []);
  useEffect(() => {
    const box = messagesBox.current;
    if (!box || !turns.length) return;
    const latest = box.querySelector<HTMLElement>("article:last-of-type");
    const top =
      !busy && !error && turns.at(-1)?.role === "assistant" && latest
        ? latest.getBoundingClientRect().top -
          box.getBoundingClientRect().top +
          box.scrollTop
        : box.scrollHeight;
    box.scrollTo({ top, behavior: "smooth" });
  }, [turns, busy, error]);
  async function request(messages: ChatMessage[]) {
    const version = ++generation.current;
    setBusy(true);
    setError("");
    setFailed(undefined);
    try {
      const response = await round3.chat(messages.slice(-20));
      if (version !== generation.current) return;
      setTurns((previous) => [
        ...previous,
        { role: "assistant", content: response.answer, response },
      ]);
    } catch (e) {
      if (version !== generation.current) return;
      setError((e as Error).message);
      setFailed(messages);
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }
  function send(content: string) {
    const text = content.trim();
    if (!text || busy || failed) return;
    const message: ChatMessage = { role: "user", content: text.slice(0, 1000) };
    const messages = [
      ...turns.map(({ role, content }) => ({ role, content })),
      message,
    ].slice(-20);
    setTurns((previous) => [...previous, message]);
    setDraft("");
    void request(messages);
  }
  return (
    <div className="page-content round3 r4-page">
      <header className="r4-heading">
        <div>
          <p>Trợ lý cửa hàng</p>
          <h1>Hỏi AI</h1>
        </div>
        <button
          onClick={() => {
            generation.current++;
            setTurns([]);
            setDraft("");
            setError("");
            setFailed(undefined);
            setBusy(false);
          }}
        >
          <Plus size={18} aria-hidden="true" />
          Cuộc hỏi mới
        </button>
      </header>
      <div className="r4-layout">
        <section className="r4-conversation" aria-label="Hội thoại với AI">
          <div
            ref={messagesBox}
            className="r4-messages"
            role="log"
            aria-label="Tin nhắn"
          >
            {!turns.length && (
              <div className="r4-welcome">
                <span className="r4-avatar">
                  <MessageCircle size={28} aria-hidden="true" />
                </span>
                <h2>Anh/chị muốn xem gì trong sổ?</h2>
                <p>
                  Mình có thể giúp đối chiếu khách hàng, lịch trả tiền hàng và
                  dòng tiền cửa hàng.
                </p>
                <div className="r4-prompts">
                  {CHAT_QUESTIONS.map((q) => (
                    <button key={q} onClick={() => send(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((turn, i) => (
              <article
                key={i}
                className={"r4-turn " + turn.role}
                aria-label={
                  turn.role === "user" ? "Câu hỏi của bạn" : "AI trả lời"
                }
              >
                <span className="r4-turn-label">
                  {turn.role === "user" ? "Anh/chị" : "Modebt AI"}
                </span>
                <p className="r4-answer">{turn.content}</p>
                {turn.response && (
                  <>
                    {turn.response.offers?.map((offer) => (
                      <FinanceOfferCard key={offer.id} offer={offer} />
                    ))}
                    {turn.response.askBuy && (
                      <AskBuyCard result={turn.response.askBuy} />
                    )}
                    <div className="r4-links">
                      {turn.response.links.map((link) => (
                        <Link
                          key={link.href}
                          className="button"
                          href={link.href}
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                    <div className="r4-followups">
                      {turn.response.suggestions.map((q) => (
                        <button
                          disabled={busy || !!failed}
                          key={q}
                          onClick={() => send(q)}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </article>
            ))}
            {busy && (
              <p className="r4-thinking" role="status">
                Mình đang xem số liệu trong sổ…
              </p>
            )}
            {error && (
              <div className="r4-error" role="alert">
                <p>{error}</p>
                {failed && (
                  <button onClick={() => void request(failed)}>Thử lại</button>
                )}
              </div>
            )}
          </div>
          <form
            className="r4-composer"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <label htmlFor="shop-question">Câu hỏi của anh/chị</label>
            <div>
              <textarea
                id="shop-question"
                rows={2}
                maxLength={1000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  // Enter gửi, Shift+Enter xuống dòng (không gửi khi đang gõ dấu tiếng Việt)
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.nativeEvent.keyCode !== 229
                  ) {
                    e.preventDefault();
                    if (draft.trim() && !busy && !failed) send(draft);
                  }
                }}
                placeholder="Hỏi về cửa hàng của mình…"
                disabled={busy || !!failed}
              />
              <button
                className="primary"
                disabled={busy || !!failed || !draft.trim()}
              >
                <Send size={18} aria-hidden="true" />
                Gửi
              </button>
            </div>
            <p>AI trả lời từ số liệu trong sổ, bạn kiểm tra lại</p>
          </form>
        </section>
        <aside className="r4-context">
          <h2>Số liệu đang dùng</h2>
          {figures ? (
            <>
              {[
                ["Tiền đang có", figures.cash],
                ["Cần trả 7 ngày", figures.due],
                ["Khách chưa thanh toán", figures.outstanding],
              ].map(([label, value]) => (
                <div className="r3-value-row" key={label}>
                  <span>{label}</span>
                  <strong>{formatVnd(Number(value))}</strong>
                </div>
              ))}
              <Link href="/so">Xem Tổng quan →</Link>
            </>
          ) : (
            <p>{contextError || "Đang mở số liệu…"}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
