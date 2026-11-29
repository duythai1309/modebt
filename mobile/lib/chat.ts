import type {
  ChatMessage,
  ChatRequest,
  ChatResponse,
} from "../shared/contracts";
export const CHAT_PROMPTS = [
  "Hôm nay nên nhắc khách nào?",
  "Tuần này cần trả nhà cung cấp bao nhiêu?",
  "Nhập thêm 8 triệu bánh kẹo Tết được không?",
  "Tháng này tiệm lời bao nhiêu?",
];
export const CHAT_NOTE = "AI trả lời từ số liệu trong sổ, bạn kiểm tra lại";
export type ChatTurn = {
  id: number;
  question: string;
  status: "pending" | "done" | "error";
  response?: ChatResponse;
  error?: string;
};
export type ChatState = { turns: ChatTurn[]; input: string; busy: boolean };
export type ChatTransport = (
  request: ChatRequest,
  signal?: AbortSignal,
) => Promise<ChatResponse>;
export function chatMessages(
  turns: ChatTurn[],
  question: string,
): ChatMessage[] {
  return [
    ...turns
      .filter((t) => t.status === "done" && t.response)
      .flatMap((t) => [
        { role: "user" as const, content: t.question.slice(0, 1000) },
        {
          role: "assistant" as const,
          content: t.response!.answer.trim().slice(0, 1000),
        },
      ])
      .slice(-19),
    { role: "user", content: question.trim().slice(0, 1000) },
  ];
}
export class ChatSession {
  private state: ChatState = { turns: [], input: "", busy: false };
  private listeners = new Set<() => void>();
  private generation = 0;
  private seq = 0;
  private scope = "";
  private active: AbortController | null = null;
  constructor(private transport: ChatTransport) {}
  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private emit(state: ChatState) {
    this.state = state;
    this.listeners.forEach((fn) => fn());
  }
  setInput = (input: string) =>
    this.emit({ ...this.state, input: input.slice(0, 1000) });
  setScope = (scope: string) => {
    if (scope !== this.scope) {
      this.scope = scope;
      this.clear();
    }
  };
  clear = () => {
    this.generation++;
    this.active?.abort();
    this.active = null;
    this.emit({ turns: [], input: "", busy: false });
  };
  cancel = () => {
    this.generation++;
    this.active?.abort();
    this.active = null;
  };
  send = (text: string) => {
    const question = text.trim();
    if (!question || question.length > 1000 || this.state.busy) return false;
    const turn: ChatTurn = { id: ++this.seq, question, status: "pending" };
    const previous = this.state.turns;
    this.emit({ turns: [...previous, turn], busy: true, input: "" });
    void this.request(turn, previous);
    return true;
  };
  retry = (id: number) => {
    const i = this.state.turns.findIndex(
      (t) => t.id === id && t.status === "error",
    );
    if (i < 0 || this.state.busy) return false;
    const turn = {
      ...this.state.turns[i],
      status: "pending" as const,
      error: undefined,
    };
    const previous = this.state.turns.slice(0, i);
    this.emit({
      ...this.state,
      turns: this.state.turns.map((t) => (t.id === id ? turn : t)),
      busy: true,
    });
    void this.request(turn, previous);
    return true;
  };
  private async request(turn: ChatTurn, previous: ChatTurn[]) {
    const gen = this.generation;
    const controller = new AbortController();
    this.active = controller;
    try {
      const response = await this.transport(
        { messages: chatMessages(previous, turn.question) },
        controller.signal,
      );
      if (gen !== this.generation || controller.signal.aborted) return;
      if (!response?.answer?.trim())
        throw new Error("Chưa nhận được câu trả lời. Bạn thử lại nhé.");
      this.emit({
        ...this.state,
        busy: false,
        turns: this.state.turns.map((t) =>
          t.id === turn.id
            ? { ...t, status: "done", response, error: undefined }
            : t,
        ),
      });
    } catch (e) {
      if (gen !== this.generation || controller.signal.aborted) return;
      this.emit({
        ...this.state,
        busy: false,
        turns: this.state.turns.map((t) =>
          t.id === turn.id
            ? {
                ...t,
                status: "error",
                error:
                  e instanceof Error
                    ? e.message
                    : "Chưa trả lời được. Bạn thử lại nhé.",
              }
            : t,
        ),
      });
    } finally {
      if (this.active === controller) this.active = null;
    }
  }
}
export type ChatRoute =
  | "/drawer"
  | "/reports"
  | "/scan-book"
  | "/customers"
  | "/suppliers"
  | {
      pathname: "/party";
      params: { id: string; role: "customer" | "supplier" };
    };
export function chatRoute(href: string, canWrite = true): ChatRoute | null {
  const fixed: Record<string, ChatRoute> = {
    "/cashflow": "/drawer",
    "/reports": "/reports",
    "/import": "/scan-book",
    "/customers": "/customers",
    "/suppliers": "/suppliers",
  };
  if (Object.hasOwn(fixed, href))
    return href === "/import" && !canWrite ? null : fixed[href];
  const m = href.match(
    /^\/(customers|suppliers)\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i,
  );
  return m
    ? {
        pathname: "/party",
        params: {
          id: m[2],
          role: m[1].toLowerCase() === "suppliers" ? "supplier" : "customer",
        },
      }
    : null;
}
