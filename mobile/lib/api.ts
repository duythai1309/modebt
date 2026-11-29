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
export type TokenSource = () => Promise<string>;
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
  ): Promise<T> {
    const accessToken = await token();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
    };
    if (!multipart) headers["Content-Type"] = "application/json";
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 45000);
    try {
      const response = await fetcher(`${base.replace(/\/$/, "")}/api/${path}`, {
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
      return data as T;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (e instanceof Error && e.name === "AbortError")
        throw new Error("Kết nối quá lâu. Kiểm tra mạng và thử lại.");
      throw new Error("Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
    } finally {
      clearTimeout(timer);
    }
  }
  return {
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
    transcribe: (audio: FormData) =>
      request<TranscribeResponse>("ai/transcribe", "POST", audio, true),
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
