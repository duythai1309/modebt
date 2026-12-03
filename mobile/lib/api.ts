import { readImageStream, ImageStreamError } from "./image-stream";
import type {
  Customer,
  CustomerSummary,
  Entry,
  CreateCustomer,
  CreateEntry,
  UpdateShop,
  Shop,
  Reports,
  ParseEntryResponse,
  ReminderResponse,
  Tone,
  LogReminder,
  DemoSeedResponse,
  TranscribeResponse,
  Promise_,
  ScanKind,
  ScanResponse,
  ImportRequest,
  ImportResponse,
  CashDrawer,
  UpdateCash,
  Profit,
  UpdateProfit,
  AskBuyRequest,
  AskBuyResponse,
  IncomingPayment,
  SimulateIncoming,
  ConfirmIncoming,
  Weekly,
  Member,
  MemberRole,
  CreateInvite,
  Invite,
  JoinShop,
  ChatRequest,
  ChatResponse,
  FinanceOffer,
  CalendarResponse,
  TodoResponse,
  AgentRequest,
  AgentResponse,
  AgentHistory,
  HistoryTurn,
  HistoryScope,
  AgentImageEvent,
  ConfirmAction,
  ConfirmPlan,
  PlanResult,
  ConfirmResult,
  CreatePromise,
} from "../shared/contracts";
import type { z } from "zod";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export type TokenSource = (force?: boolean) => Promise<string>;
export function createApi(
  base: string,
  token: TokenSource,
  fetcher: typeof fetch = fetch,
) {
  async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    multipart = false,
    externalSignal?: AbortSignal,
    timeoutMs = 45000,
    onEvent?: (event: AgentImageEvent) => void,
  ): Promise<T> {
    const accessToken = await token();
    // Chuỗi rỗng = dùng chung phiên cookie của sổ web (cùng tên miền), không gửi Bearer.
    const headers: Record<string, string> = accessToken
      ? { Authorization: `Bearer ${accessToken}` }
      : {};
    if (onEvent && typeof window !== "undefined")
      headers.Accept = "application/x-ndjson";
    if (!multipart) headers["Content-Type"] = "application/json";
    const abort = new AbortController();
    const cancel = () => abort.abort();
    if (externalSignal?.aborted) cancel();
    externalSignal?.addEventListener("abort", cancel);
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      let response = await fetcher(`${base.replace(/\/$/, "")}/api/${path}`, {
        method,
        headers,
        body:
          body === undefined
            ? undefined
            : multipart
              ? (body as FormData)
              : JSON.stringify(body),
        signal: abort.signal,
      });
      if (response.status === 401) {
        const fresh = await token(true);
        if (method === "GET") {
          const retryHeaders = { ...headers };
          delete retryHeaders.Authorization;
          if (fresh) retryHeaders.Authorization = `Bearer ${fresh}`;
          response = await fetcher(`${base.replace(/\/$/, "")}/api/${path}`, {
            method,
            headers: retryHeaders,
            signal: abort.signal,
            credentials: "same-origin",
          });
        }
      }
      if (
        response.ok &&
        onEvent &&
        response.headers.get("Content-Type")?.includes("application/x-ndjson")
      )
        return (await readImageStream(response, onEvent, abort.signal)) as T;
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok)
        throw new ApiError(
          response.status,
          data &&
            typeof data === "object" &&
            "error" in data &&
            typeof data.error === "string"
            ? data.error
            : "Chưa xử lý được. Bạn thử lại nhé.",
        );
      if (onEvent) onEvent({ stage: "final", response: data as AgentResponse });
      return data as T;
    } catch (e) {
      if (e instanceof ApiError || e instanceof ImageStreamError) throw e;
      if (typeof __DEV__ !== "undefined" && __DEV__)
        console.warn(
          "Lỗi kết nối Modebt:",
          e instanceof Error ? e.message : String(e),
        );
      if (e instanceof Error && e.name === "AbortError")
        throw new Error("Kết nối quá lâu. Kiểm tra mạng và thử lại.");
      throw new Error("Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", cancel);
    }
  }
  return {
    getHistory: (
      options: {
        before?: string;
        actionIds?: string[];
        scope?: HistoryScope;
      } = {},
    ) => {
      const q = new URLSearchParams({ limit: "50" });
      if (options.scope) {
        q.set("shopId", options.scope.shopId);
        q.set("userId", options.scope.userId);
      }
      if (options.before) q.set("before", options.before);
      if (options.actionIds?.length)
        q.set("actionIds", options.actionIds.join(","));
      return request<AgentHistory>(`ai/history?${q}`);
    },
    appendHistory: (body: { turns: HistoryTurn[]; scope?: HistoryScope }) =>
      request<{ ok: true; turns?: HistoryTurn[] }>("ai/history", "POST", body),
    confirmPlan: (id: string, body: ConfirmPlan) =>
      request<PlanResult>(
        `ai/agent/plans/${encodeURIComponent(id)}/confirm`,
        "POST",
        body,
      ),
    undoPlan: (id: string) =>
      request<{
        entryIds: string[];
        failed: { entryId: string; error: string }[];
      }>(`ai/agent/plans/${encodeURIComponent(id)}/undo`, "POST", {}),
    agentImage: (
      form: FormData,
      signal?: AbortSignal,
      onEvent?: (event: AgentImageEvent) => void,
    ) =>
      request<AgentResponse>(
        "ai/agent/image",
        "POST",
        form,
        true,
        signal,
        120000,
        onEvent,
      ),
    agent: (body: AgentRequest, signal?: AbortSignal) =>
      request<AgentResponse>("ai/agent", "POST", body, false, signal),
    confirmAction: (id: string, body: ConfirmAction) =>
      request<ConfirmResult>(
        `ai/agent/actions/${encodeURIComponent(id)}/confirm`,
        "POST",
        body,
      ),
    cancelAction: (id: string) =>
      request<{ ok: true }>(
        `ai/agent/actions/${encodeURIComponent(id)}/cancel`,
        "POST",
      ),
    getTodos: (refresh = false) =>
      request<TodoResponse>(`ai/todos${refresh ? "?refresh=1" : ""}`),
    createPromise: (body: CreatePromise) =>
      request<Promise_>("promises", "POST", body),
    getCalendar: (from: string, to: string) =>
      request<CalendarResponse>(
        `calendar?${new URLSearchParams({ from, to })}`,
      ),
    getOffers: () => request<FinanceOffer[]>("offers"),
    chat: (body: ChatRequest, signal?: AbortSignal) =>
      request<ChatResponse>("ai/chat", "POST", body, false, signal),
    scan: (image: FormData, kind: ScanKind) => {
      image.append("kind", kind);
      return request<ScanResponse>("ai/scan", "POST", image, true);
    },
    importEntries: (body: z.input<typeof ImportRequest>) =>
      request<ImportResponse>("import", "POST", body),
    getCash: () => request<CashDrawer>("cash"),
    updateCash: (body: z.infer<typeof UpdateCash>) =>
      request<CashDrawer>("cash", "PUT", body),
    getProfit: (month?: string) =>
      request<Profit>(
        `profit${month ? "?month=" + encodeURIComponent(month) : ""}`,
      ),
    updateProfit: (body: z.infer<typeof UpdateProfit>) =>
      request<Profit>("profit", "PUT", body),
    askBuy: (body: z.infer<typeof AskBuyRequest>) =>
      request<AskBuyResponse>("ai/ask-buy", "POST", body),
    getIncoming: (status: "pending" | "matched" | "ignored" = "pending") =>
      request<IncomingPayment[]>(`incoming?status=${status}`),
    simulateIncoming: (body: z.input<typeof SimulateIncoming>) =>
      request<IncomingPayment>("incoming", "POST", body),
    confirmIncoming: (id: string, body: z.infer<typeof ConfirmIncoming>) =>
      request<{ incoming: IncomingPayment; entry: Entry | null }>(
        `incoming/${id}/confirm`,
        "POST",
        body,
      ),
    getWeekly: () => request<Weekly>("weekly"),
    getMembers: () => request<{ me: Member; members: Member[] }>("members"),
    createInvite: (body: z.infer<typeof CreateInvite>) =>
      request<Invite>("members/invite", "POST", body),
    joinShop: (body: z.infer<typeof JoinShop>) =>
      request<{ shop: Shop; me: Member }>("members/join", "POST", body),
    updateMember: (id: string, body: { role: MemberRole }) =>
      request<Member>(`members/${id}`, "PATCH", body),
    removeMember: (id: string) =>
      request<{ ok: true }>(`members/${id}`, "DELETE"),
    getShop: () => request<Shop>("shop"),
    updateShop: (body: z.input<typeof UpdateShop>) =>
      request<Shop>("shop", "PATCH", body),
    seedDemo: () => request<DemoSeedResponse>("demo/seed", "POST"),
    listCustomers: (
      query: {
        role?: "customer" | "supplier";
        sort?: "balance" | "risk" | "due" | "overdue";
        q?: string;
      } = {},
    ) => request<CustomerSummary[]>(`customers?${new URLSearchParams(query)}`),
    getCustomer: (id: string) =>
      request<{
        customer: CustomerSummary;
        entries: Entry[];
        promises: Promise_[];
      }>(`customers/${id}`),
    createCustomer: (body: z.input<typeof CreateCustomer>) =>
      request<Customer>("customers", "POST", body),
    createEntry: (body: z.input<typeof CreateEntry>) =>
      request<Entry>("entries", "POST", body),
    voidEntry: (id: string, body: { reason: string }) =>
      request<{ voided: Entry; replacement: Entry | null }>(
        `entries/${id}/void`,
        "POST",
        body,
      ),
    getReports: () => request<Reports>("reports"),
    transcribe: (audio: FormData, signal?: AbortSignal) =>
      request<TranscribeResponse>("ai/transcribe", "POST", audio, true, signal),
    parseEntry: (text: string) =>
      request<ParseEntryResponse>("ai/parse-entry", "POST", { text }),
    draftReminder: (customerId: string, tone: Tone) =>
      request<ReminderResponse>("ai/reminder", "POST", { customerId, tone }),
    logReminder: (body: z.input<typeof LogReminder>) =>
      request<{ ok: true }>("reminders", "POST", body),
    getShareLink: (customerId: string) =>
      request<{ token: string; url: string }>("share-links", "POST", {
        customerId,
      }),
  };
}
