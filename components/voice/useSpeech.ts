"use client";
import { useEffect, useRef, useState } from 'react';
type Recognition = {
    lang: string;
    interimResults: boolean;
    onresult: ((e: {
        results: {
            [i: number]: {
                [i: number]: {
                    transcript: string;
                };
            };
            length: number;
        };
    }) => void) | null;
    onerror: ((e: {
        error: string;
    }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
    abort: () => void;
};
type SpeechWindow = Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
};
export function useSpeech() { const ref = useRef<Recognition | null>(null); const [supported, setSupported] = useState(false); const [listening, setListening] = useState(false); const [transcript, setTranscript] = useState(''); const [error, setError] = useState(''); useEffect(() => { const w = window as SpeechWindow; const C = w.SpeechRecognition ?? w.webkitSpeechRecognition; if (!C)
    return; const r = new C(); ref.current = r; r.lang = 'vi-VN'; r.interimResults = true; r.onresult = e => { let t = ''; for (let i = 0; i < e.results.length; i++)
    t += e.results[i][0].transcript; setTranscript(t); }; r.onerror = e => { setError(e.error === 'not-allowed' ? 'Bạn chưa cho phép dùng micro. Hãy nhập bằng chữ.' : 'Chưa nghe rõ. Bạn thử lại hoặc nhập bằng chữ nhé.'); setListening(false); }; r.onend = () => setListening(false); queueMicrotask(() => setSupported(true)); return () => { r.onend = null; r.onerror = null; r.onresult = null; r.abort(); }; }, []); return { supported, listening, transcript, error, start: () => { setError(''); setTranscript(''); try {
        ref.current?.start();
        setListening(true);
    }
    catch {
        setError('Micro đang bận. Bạn thử lại nhé.');
    } }, stop: () => ref.current?.stop() }; }
