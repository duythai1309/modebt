"use client";
/* eslint-disable @next/next/no-img-element -- reuse the small shipped Moni asset */
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type {
  AgentMessage,
  AgentResponse,
  ConfirmResult,
  ProposedAction,
} from "@/lib/contracts";
import { AgentRequest } from "@/lib/contracts";
import { assistantVisible, cleanContext } from "@/lib/client/page-context";
import { ledgerChanged } from "@/lib/client/useLedgerLoad";
import { useLedgerActions } from "@/lib/client/LedgerContext";
import { usePageContext } from "./usePageContext";
import "./assistant.css";

const AVATAR = "/ai/assets/assets/ai/moni.ef35105c63772e33bcd18983238efbe0.png";
const STORAGE = "modebt-page-assistant-v1";
type Turn = AgentMessage & { response?: AgentResponse };
type ActionState = { status: "confirmed" | "cancelled"; text: string };
async function post<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json();
  if (!res.ok)
    throw new Error(
      data.error || "Chưa kết nối được với Moni. Anh/chị thử lại nhé.",
    );
  return data;
}
function complex(action: ProposedAction) {
  return (
    action.draft ||
    action.candidates.length > 0 ||
    action.kind === "import" ||
    (action.kind === "entry" && !action.entry?.partyId)
  );
}
export function PageAssistant() {
  const path = usePathname();
  const enabled = assistantVisible(path);
  const readContext = usePageContext();
  const { canWrite } = useLedgerActions();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [states, setStates] = useState<Record<string, ActionState>>({});
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [contextOn, setContextOn] = useState(true);
  const [title, setTitle] = useState("");
  const [selection, setSelection] = useState<{ path: string; text: string }>();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState("");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);

  /* eslint-disable react-hooks/set-state-in-effect -- hydrate browser-only session storage after SSR */
  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(STORAGE) || "null");
      if (stored && Array.isArray(stored.turns)) {
        setTurns(
          stored.turns
            .filter(
              (t: Turn) =>
                (t.role === "user" || t.role === "assistant") &&
                typeof t.text === "string" &&
                t.text.trim(),
            )
            .slice(-40),
        );
        setStates(stored.states ?? {});
      }
    } catch {
      /* An unavailable store does not prevent chatting. */
    }
    setReady(true);
    return () => {
      controller.current?.abort();
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (ready)
      try {
        sessionStorage.setItem(STORAGE, JSON.stringify({ turns, states }));
      } catch {}
  }, [ready, turns, states]);
  useEffect(() => {
    const el = dialog.current;
    if (open && enabled) {
      el?.showModal();
      input.current?.focus();
    } else {
      const wasOpen = el?.open;
      el?.close();
      if (wasOpen) launcher.current?.focus();
    }
  }, [open, enabled]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !enabled ||
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== "k" ||
        e.altKey ||
        e.isComposing
      )
        return;
      if (document.querySelector("dialog[open]:not(.moni-panel)")) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      setTitle(readContext().title);
    };
    update();
    const main = document.querySelector("main.app-main");
    const observer = new MutationObserver(update);
    if (main)
      observer.observe(main, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["aria-selected", "aria-pressed"],
      });
    return () => observer.disconnect();
  }, [path, enabled, readContext]);
  useEffect(() => {
    const capture = () => {
      const value = window.getSelection();
      const anchor = value?.anchorNode?.parentElement;
      const focus = value?.focusNode?.parentElement;
      const text = value?.toString().trim() ?? "";
      if (
        text &&
        anchor?.closest("main") &&
        focus?.closest("main") &&
        !anchor.closest('input,textarea,[contenteditable="true"]')
      )
        setSelection({
          path: window.location.pathname,
          text: cleanContext(text, 500),
        });
      else if (!open) setSelection(undefined);
    };
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, [open]);
  useEffect(() => {
    if (open) bottom.current?.scrollIntoView({ block: "nearest" });
  }, [turns, busy, open]);

  function close() {
    dialog.current?.close();
    setOpen(false);
    launcher.current?.focus();
  }
  function newChat() {
    if (pendingAction) return;
    generation.current++;
    controller.current?.abort();
    setTurns([]);
    setStates({});
    setError("");
    setFailed("");
    setDraft("");
    setBusy(false);
    setSelection(undefined);
  }
  async function send(value: string) {
    const text = value.trim().slice(0, 1000);
    if (!text || busy || pendingAction || !ready) return;
    const requestTurns: Turn[] = [...turns, { role: "user", text }];
    const request = AgentRequest.parse({
      messages: requestTurns
        .map(({ role, text }) => ({ role, text: text.slice(0, 1000) }))
        .slice(-20),
      source: "text",
      ...(contextOn
        ? {
            pageContext: readContext(
              selection?.path === window.location.pathname
                ? selection.text
                : undefined,
            ),
          }
        : {}),
    });
    const version = ++generation.current;
    const abort = new AbortController();
    controller.current = abort;
    setTurns(requestTurns);
    setDraft("");
    setBusy(true);
    setError("");
    setFailed("");
    try {
      const response = await post<AgentResponse>(
        "/api/ai/agent",
        request,
        abort.signal,
      );
      if (version !== generation.current) return;
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text:
            response.reply.trim() || "Anh/chị kiểm tra đề xuất bên dưới nhé.",
          response,
        },
      ]);
      setSelection(undefined);
    } catch (e) {
      if (version === generation.current) {
        setError((e as Error).message);
        setFailed(text);
      }
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }
  async function act(action: ProposedAction, confirm: boolean) {
    if (pendingAction || busy || states[action.id]) return;
    setPendingAction(action.id);
    setError("");
    try {
      const result = await post<ConfirmResult>(
        `/api/ai/agent/actions/${encodeURIComponent(action.id)}/${confirm ? "confirm" : "cancel"}`,
        {},
      );
      setStates((prev) => ({
        ...prev,
        [action.id]: {
          status: confirm ? "confirmed" : "cancelled",
          text: confirm ? result.summary : "Đã huỷ đề xuất. Chưa ghi vào sổ.",
        },
      }));
      if (confirm) ledgerChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPendingAction("");
    }
  }
  if (!enabled) return null;
  return (
    <div className="moni-widget" data-testid="page-assistant">
      {selection?.path === path && !open && (
        <button
          className="moni-selection"
          onClick={() => {
            setContextOn(true);
            setOpen(true);
            setDraft("Giải thích đoạn này giúp tôi");
          }}
        >
          Hỏi Moni về đoạn này
        </button>
      )}
      <button
        ref={launcher}
        className="moni-launcher"
        aria-label="Mở Trợ lý AI Moni"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="moni-panel"
        title="Trợ lý AI Moni (Ctrl/Cmd+K)"
        onClick={() => setOpen(true)}
      >
        <img src={AVATAR} alt="" />
        <span>Hỏi Moni</span>
      </button>
      <dialog
        ref={dialog}
        id="moni-panel"
        className="moni-panel"
        onKeyDown={(e) => {
          if (e.key !== "Tab") return;
          const focusable = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              'button:not([disabled]),a[href],textarea:not([disabled]),input:not([disabled]),[tabindex="0"]',
            ),
          ).filter((el) => el.checkVisibility());
          const index = focusable.indexOf(
            document.activeElement as HTMLElement,
          );
          if (!focusable.length) {
            e.preventDefault();
            return;
          }
          if (e.shiftKey && index <= 0) {
            e.preventDefault();
            focusable.at(-1)?.focus();
          } else if (
            !e.shiftKey &&
            (index === -1 || index === focusable.length - 1)
          ) {
            e.preventDefault();
            focusable[0].focus();
          }
        }}
        aria-labelledby="moni-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (
            e.target === e.currentTarget &&
            (e.clientX < e.currentTarget.getBoundingClientRect().left ||
              e.clientY < e.currentTarget.getBoundingClientRect().top)
          )
            close();
        }}
      >
        <header className="moni-header">
          <img src={AVATAR} alt="" />
          <div>
            <h2 id="moni-title">Trợ lý AI Moni</h2>
            <span>Cùng anh/chị xem sổ</span>
          </div>
          <button type="button" aria-label="Đóng Trợ lý AI" onClick={close}>
            ×
          </button>
        </header>
        <div className="moni-tools">
          <button
            className="moni-chip"
            aria-pressed={contextOn}
            onClick={() => setContextOn((v) => !v)}
            title="Bấm để bật hoặc tắt gửi ngữ cảnh trang"
          >
            {contextOn ? `Đang xem: ${title}` : "Đã tắt ngữ cảnh trang"}
          </button>
          <button onClick={newChat} disabled={!!pendingAction}>
            Trò chuyện mới
          </button>
        </div>
        <div
          className="moni-messages"
          role="log"
          aria-label="Hội thoại với Moni"
          aria-live="polite"
          aria-busy={busy}
        >
          {!turns.length && (
            <div className="moni-welcome">
              <img src={AVATAR} alt="Moni" />
              <h3>Anh/chị muốn xem gì?</h3>
              <p>
                Mình giúp anh/chị hiểu trang đang xem. Mọi khoản ghi thêm đều
                cần anh/chị xác nhận.
              </p>
              {["Số này nghĩa là gì?", "Tôi nên làm gì hôm nay?"].map((q) => (
                <button key={q} onClick={() => void send(q)} disabled={!ready}>
                  {q}
                </button>
              ))}
            </div>
          )}
          {turns.map((turn, i) => (
            <article
              key={i}
              className={`moni-turn moni-${turn.role}`}
              aria-label={turn.role === "user" ? "Anh/chị hỏi" : "Moni trả lời"}
            >
              <strong>{turn.role === "user" ? "Anh/chị" : "Moni"}</strong>
              <p>{turn.text}</p>
              {turn.response?.actions.map((action) => (
                <section
                  className="moni-action"
                  key={action.id}
                  aria-label="Đề xuất chờ xác nhận"
                >
                  <h3>{action.title}</h3>
                  {action.lines.map((line, j) => (
                    <p key={j}>
                      <strong>{line.label}: </strong>
                      {line.value}
                    </p>
                  ))}
                  {action.warnings.map((w, j) => (
                    <p key={j}>{w}</p>
                  ))}
                  {states[action.id] ? (
                    <p role="status">{states[action.id].text}</p>
                  ) : (
                    <>
                      {complex(action) ? (
                        <a href="/ai">Mở trong Trợ lý AI để chọn hoặc sửa</a>
                      ) : (
                        <>
                          <p>
                            Kiểm tra số tiền trước khi xác nhận. Muốn sửa?{" "}
                            <a href="/ai">Mở trong Trợ lý AI</a>
                          </p>
                          <button
                            className="moni-primary"
                            disabled={
                              !canWrite ||
                              busy ||
                              !!pendingAction ||
                              Date.parse(action.expiresAt) <= Date.now()
                            }
                            onClick={() => void act(action, true)}
                          >
                            Xác nhận
                          </button>
                        </>
                      )}
                      <button
                        disabled={busy || !!pendingAction}
                        onClick={() => void act(action, false)}
                      >
                        Huỷ
                      </button>
                    </>
                  )}
                </section>
              ))}
              {turn.response?.cards?.some(
                (card) => card.type !== "choices",
              ) && <a href="/ai">Xem thêm trong Trợ lý AI</a>}
              <div className="moni-suggestions">
                {[
                  ...(turn.response?.suggestions ?? []),
                  ...(turn.response?.cards?.flatMap((c) =>
                    c.type === "choices" ? c.options : [],
                  ) ?? []),
                ].map((q, j) => (
                  <button
                    key={j}
                    disabled={busy || !!pendingAction || !!failed}
                    onClick={() => void send(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </article>
          ))}
          {busy && (
            <p className="moni-thinking" role="status">
              <img src={AVATAR} alt="" />
              Moni đang xem sổ giúp anh/chị…
            </p>
          )}
          {error && (
            <div role="alert">
              <p>{error}</p>
              {failed && (
                <button
                  onClick={() => {
                    setDraft(failed);
                    setFailed("");
                    setError("");
                  }}
                >
                  Sửa câu hỏi và gửi lại
                </button>
              )}
            </div>
          )}
          <div ref={bottom} />
        </div>
        <form
          className="moni-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          {contextOn && selection?.path === path && (
            <div className="moni-selected">
              <span>Đoạn đã chọn: {selection.text}</span>
              <button
                type="button"
                aria-label="Bỏ đoạn đã chọn"
                onClick={() => setSelection(undefined)}
              >
                ×
              </button>
            </div>
          )}
          <label htmlFor="moni-question">Câu hỏi của anh/chị</label>
          <div>
            <textarea
              ref={input}
              id="moni-question"
              rows={2}
              maxLength={1000}
              placeholder="Hỏi Moni về trang này…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  e.nativeEvent.keyCode !== 229
                ) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
            />
            <button
              className="moni-primary"
              disabled={!ready || busy || !!pendingAction || !draft.trim()}
              type="submit"
            >
              Gửi
            </button>
          </div>
          <small>Moni dùng số liệu trong sổ. Anh/chị kiểm tra lại nhé.</small>
        </form>
      </dialog>
    </div>
  );
}
