"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Sparkles } from "lucide-react";
import type { ParseEntryResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { useSpeech } from "@/components/voice/useSpeech";
import { ConfirmParsed } from "@/components/voice/ConfirmParsed";
export function QuickEntry({
  onDone,
  onParsed,
  example = "Quán cơm Bình Dân lấy 2 gói mì 85k",
}: {
  example?: string;
  onDone?: () => void;
  onParsed?: (result: ParseEntryResponse, transcript: string) => string | void;
}) {
  const { notify } = useLedgerActions();
  const [text, setText] = useState<string | null>(null);
  const [result, setResult] = useState<ParseEntryResponse>();
  const [heard, setHeard] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  async function parse(sentence: string) {
    const version = ++request.current;
    setHeard(sentence);
    setBusy(true);
    setError("");
    try {
      const r = await api.parseEntry(sentence);
      if (version === request.current) {
        if (onParsed) {
          const message = onParsed(r, sentence);
          if (message) setError(message);
        } else setResult(r);
      }
    } catch (e) {
      if (version === request.current) setError((e as Error).message);
    } finally {
      if (version === request.current) setBusy(false);
    }
  }
  const speech = useSpeech((sentence) => void parse(sentence));
  const current = speech.listening
    ? speech.transcript
    : (text ?? speech.transcript);
  if (result)
    return (
      <ConfirmParsed
        result={result}
        transcript={heard}
        onRetry={() => {
          request.current++;
          setResult(undefined);
          setText(null);
          if (speech.supported) speech.start();
          else setTimeout(() => textarea.current?.focus(), 0);
        }}
        onSaved={(entry, name) => {
          notify(entry, name);
          onDone?.();
        }}
      />
    );
  return (
    <section className="quick-entry">
      <div
        className={`voice-orb ${speech.listening ? "is-listening" : ""}`}
        aria-hidden="true"
      >
        {speech.listening ? (
          <div className="sound-waves">
            {[0, 1, 2, 3, 4].map((n) => (
              <span key={n} style={{ animationDelay: `${n * 100}ms` }} />
            ))}
          </div>
        ) : (
          <Mic size={32} />
        )}
      </div>
      <h3>
        {speech.listening
          ? "Đang nghe…"
          : busy
            ? "Đang hiểu câu vừa nghe…"
            : "Nói một câu, ghi một khoản."}
      </h3>
      <p className="muted">
        Ví dụ: “{example}”. Bạn luôn được kiểm tra trước khi lưu.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (speech.listening) speech.stop();
          else void parse(current);
        }}
      >
        <label>
          Lời ghi nhanh
          <textarea
            ref={textarea}
            aria-label="Lời ghi nhanh"
            rows={3}
            maxLength={500}
            placeholder={example}
            value={current}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {speech.supported && (
          <button
            type="button"
            disabled={busy}
            className={speech.listening ? "listening" : "soft-button"}
            aria-pressed={speech.listening}
            onClick={() => {
              if (speech.listening) speech.stop();
              else {
                setText(null);
                speech.start();
              }
            }}
          >
            {speech.listening ? (
              <Square size={20} aria-hidden="true" />
            ) : (
              <Mic size={20} aria-hidden="true" />
            )}
            {speech.listening ? "Dừng nghe" : "Nói để ghi"}
          </button>
        )}
        <button className="primary" disabled={busy || !current.trim()}>
          <Sparkles size={19} aria-hidden="true" />
          {busy ? "Đang hiểu…" : "Kiểm tra khoản ghi"}
        </button>
      </form>
      {(speech.listening || busy) && (
        <p role="status">
          {speech.listening
            ? "Đang nghe tiếng Việt…"
            : "Đang hiểu câu vừa nghe…"}
        </p>
      )}
      {(error || speech.error) && (
        <p className="error" role="alert">
          {error || speech.error}
        </p>
      )}
    </section>
  );
}
