"use client";
import { useState } from "react";
import { Mic, Square, Sparkles } from "lucide-react";
import type { ParseEntryResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { useSpeech } from "@/components/voice/useSpeech";
import { ConfirmParsed } from "@/components/voice/ConfirmParsed";
export function QuickEntry({ onDone }: { onDone?: () => void }) {
  const speech = useSpeech();
  const { notify } = useLedgerActions();
  const [text, setText] = useState<string | null>(null);
  const [result, setResult] = useState<ParseEntryResponse>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = speech.listening
    ? speech.transcript
    : (text ?? speech.transcript);
  return (
    <section className="quick-entry">
      <div className="voice-orb" aria-hidden="true">
        <Mic size={32} />
      </div>
      <h3>Kể một câu, ghi một khoản.</h3>
      <p className="muted">
        Ví dụ: “Chị Lan lấy 2 gói mì 85k”. Bạn luôn được kiểm tra trước khi lưu.
      </p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          speech.stop();
          setBusy(true);
          setError("");
          try {
            setResult(await api.parseEntry(current));
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Lời ghi nhanh
          <textarea
            aria-label="Lời ghi nhanh"
            rows={3}
            maxLength={500}
            placeholder="Chị Lan lấy hàng 85k"
            value={current}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {speech.supported && (
          <button
            type="button"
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
            {speech.listening ? <Square size={20} /> : <Mic size={20} />}{" "}
            {speech.listening ? "Dừng nghe" : "Nói để ghi"}
          </button>
        )}
        <button className="primary" disabled={busy || !current.trim()}>
          <Sparkles size={19} aria-hidden="true" />{" "}
          {busy ? "Đang đọc…" : "Kiểm tra khoản ghi"}
        </button>
      </form>
      {speech.listening && <p role="status">Đang nghe tiếng Việt…</p>}
      {(error || speech.error) && (
        <p className="error" role="alert">
          {error || speech.error}
        </p>
      )}
      {result && (
        <ConfirmParsed
          result={result}
          onClose={() => setResult(undefined)}
          onSaved={(entry, name) => {
            notify(entry, name);
            setText("");
            onDone?.();
          }}
        />
      )}
    </section>
  );
}
