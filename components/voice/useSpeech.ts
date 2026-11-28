"use client";
import { useEffect, useRef, useState } from "react";
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult:
    | ((e: {
        results: {
          [i: number]: { [i: number]: { transcript: string } };
          length: number;
        };
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
export function useSpeech(onFinal?: (text: string) => void) {
  const ref = useRef<Recognition | null>(null);
  const final = useRef(onFinal);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    final.current = onFinal;
  }, [onFinal]);
  useEffect(() => {
    const w = window as SpeechWindow;
    const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    ref.current = r;
    r.lang = "vi-VN";
    r.interimResults = true;
    let heard = "";
    let failed = false;
    r.onresult = (e) => {
      heard = "";
      for (let i = 0; i < e.results.length; i++)
        heard += e.results[i][0].transcript;
      setTranscript(heard);
    };
    r.onerror = (e) => {
      failed = true;
      setError(
        e.error === "not-allowed"
          ? "Micro chưa được cho phép. Nhấn biểu tượng khóa cạnh địa chỉ trang, chọn Micro → Cho phép, rồi thử lại. Bạn cũng có thể gõ câu bên dưới."
          : "Chưa nghe rõ. Bạn thử lại hoặc gõ câu bên dưới nhé.",
      );
      setListening(false);
    };
    r.onend = () => {
      setListening(false);
      if (!failed && heard.trim()) final.current?.(heard);
      heard = "";
      failed = false;
    };
    queueMicrotask(() => setSupported(true));
    return () => {
      r.onend = null;
      r.onerror = null;
      r.onresult = null;
      r.abort();
    };
  }, []);
  return {
    supported,
    listening,
    transcript,
    error,
    start: () => {
      setError("");
      setTranscript("");
      try {
        setListening(true);
        ref.current?.start();
      } catch {
        setListening(false);
        setError("Micro đang bận. Bạn thử lại hoặc gõ câu bên dưới nhé.");
      }
    },
    stop: () => ref.current?.stop(),
  };
}
