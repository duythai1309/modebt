import { mock } from "./mock";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const r = await fetch(`/api/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await r.json();
  if (!r.ok)
    throw new ApiError(r.status, data.error ?? "Không thể tải dữ liệu");
  return data;
}
const real: typeof mock = {
  seedDemo: () => request("demo/seed", "POST"),
  getShop: () => request("shop"),
  updateShop: (b) => request("shop", "PATCH", b),
  listCustomers: (q = {}) => request(`customers?${new URLSearchParams(q)}`),
  createCustomer: (b) => request("customers", "POST", b),
  getCustomer: (id) => request(`customers/${id}`),
  updateCustomer: (id, b) => request(`customers/${id}`, "PATCH", b),
  createEntry: (b) => request("entries", "POST", b),
  voidEntry: (id, b) => request(`entries/${id}/void`, "POST", b),
  createPromise: (b) => request("promises", "POST", b),
  getShareLink: (customerId) => request("share-links", "POST", { customerId }),
  revokeShareLink: (t) => request(`share-links/${t}`, "DELETE"),
  logReminder: (b) => request("reminders", "POST", b),
  getTodos: (refresh?: boolean) =>
    request("ai/todos?web=1" + (refresh ? "&refresh=1" : "")),
  getReports: () => request("reports"),
  getCalendar: (from, to) =>
    request("calendar?" + new URLSearchParams({ from, to })),
  parseEntry: (text) => request("ai/parse-entry", "POST", { text }),
  draftReminder: (customerId, tone) =>
    request("ai/reminder", "POST", { customerId, tone }),
  getStatement: (t) => request(`statement/${t}`),
};
// Browser integration tests can supply one mock ledger shared by isolated contexts.
declare global {
  interface Window {
    __modebtMockApi?: typeof mock;
  }
}
export const api =
  process.env.NEXT_PUBLIC_MOCK === "1"
    ? (typeof window !== "undefined" && window.__modebtMockApi) || mock
    : real;
