import type {
  FinanceOffer,
  ChatMessage,
  ChatResponse,
  Entry,
  CashDrawer,
  Profit,
  AskBuyResponse,
  ScanResponse,
  ImportRequest,
  ImportResponse,
  IncomingPayment,
  Member,
  Invite,
  Shop,
  Weekly,
} from "@/lib/contracts";
import { financeOffers } from "@/lib/core/offers";
import { capitalSummary } from "@/lib/core/capital";
import { UpdateCapital, type CapitalSource, type CapitalSummary } from "@/lib/contracts";
import { fallbackChat } from "@/lib/core/shop-chat";
import { mock } from "./mock";
import {
  drawer,
  profit,
  askBuy,
  matchIncoming,
  cashflow,
} from "@/lib/core/finance";
let cashValue = { cash: 1800000, bank: 2400000 };
let cashUpdatedAt = new Date().toISOString();
let capitalSources: CapitalSource[] = [];
export function mockTodoFinances() {
  // Mock: gợi ý vốn theo đáo hạn / lãi cao; độ phủ phải trả chỉ tính ở server.
  const cashOnHand = cashValue.cash + cashValue.bank;
  const totalPayable = 0;
  return {
    cash: { total: cashOnHand, updatedAt: cashUpdatedAt },
    pendingCount: payments.filter(p => p.status === "pending").length,
    capital: {
      sources: capitalSources,
      cashOnHand,
      totalPayable,
      payableCoverage: totalPayable ? Math.round((cashOnHand / totalPayable) * 100) / 100 : null,
    },
  };
}
let figures = { revenue: 62400000, cogs: 53000000, expenses: 3100000 };
const payments: IncomingPayment[] = [];
const owner: Member = {
  id: "owner",
  userId: "owner",
  role: "owner",
  label: "Máy chủ cửa hàng",
  joinedAt: new Date().toISOString(),
  lastSeenAt: null,
};
let members = [owner];
async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  if (process.env.NEXT_PUBLIC_MOCK === "1")
    return mocked(path, method, body) as Promise<T>;
  const form = body instanceof FormData;
  const res = await fetch("/api/" + path, {
    method,
    headers: form ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Không thể thực hiện");
  return data;
}
async function mocked(
  path: string,
  method: string,
  body: unknown,
): Promise<unknown> {
  const r = await mock.getReports();
  const month = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  })
    .format(new Date())
    .slice(0, 7);
  if (path === "cash") {
    if (method === "PUT") {
      cashValue = body as typeof cashValue;
      cashUpdatedAt = new Date().toISOString();
    }
    return drawer(
      cashValue.cash,
      cashValue.bank,
      r.totalPayable,
      r.dueWithin7Days,
      Math.max(0, figures.revenue - figures.cogs - figures.expenses),
      cashUpdatedAt,
    );
  }
  if (path === "capital") {
    if (method === "PUT") {
      const stamp = new Date().toISOString();
      const old = new Map(capitalSources.map((c) => [c.id, c]));
      capitalSources = UpdateCapital.parse(body).sources.map((s) => {
        const prev = s.id ? old.get(s.id) : undefined;
        const next = { ...s, id: s.id ?? crypto.randomUUID() };
        const same = prev && JSON.stringify({ ...prev, updatedAt: 0 }) === JSON.stringify({ ...next, updatedAt: 0 });
        return { ...next, updatedAt: same ? prev.updatedAt : stamp };
      });
    }
    return capitalSummary(
      capitalSources,
      { ...cashValue, totalPayable: r.totalPayable, totalOutstanding: r.totalOutstanding, dueWithin7Days: r.dueWithin7Days, collectWithin7Days: r.collectWithin7Days },
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()),
    );
  }
  if (path === "profit") {
    if (method === "PUT") figures = body as typeof figures;
    return profit(month, figures, null);
  }
  if (path.startsWith("profit?month=")) {
    const m = path.slice("profit?month=".length);
    if (m === month) return profit(month, figures, null);
    const k = 1 - ((Number(m.slice(5, 7)) * 7) % 5) / 20;
    return profit(
      m,
      {
        revenue: Math.round((figures.revenue * k) / 1000) * 1000,
        cogs: Math.round((figures.cogs * k) / 1000) * 1000,
        expenses: figures.expenses,
      },
      null,
    );
  }
  if (path === "offers") {
    return financeOffers({
      cash: (await mocked("cash", "GET", undefined)) as CashDrawer,
      profit: (await mocked("profit", "GET", undefined)) as Profit,
    });
  }
  if (path === "ai/chat") {
    const cash = (await mocked("cash", "GET", undefined)) as CashDrawer;
    const monthly = (await mocked("profit", "GET", undefined)) as Profit;
    const weekly = (await mocked("weekly", "GET", undefined)) as Weekly;
    const customers = await mock.listCustomers();
    const suppliers = await mock.listCustomers({ role: "supplier" });
    return fallbackChat((body as { messages: ChatMessage[] }).messages, {
      shopName: (await mock.getShop()).name,
      today: new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date()),
      cash,
      profit: monthly,
      totalOutstanding: r.totalOutstanding,
      totalPayable: r.totalPayable,
      dueWithin7Days: r.dueWithin7Days,
      cashflow: cashflow(
        new Intl.DateTimeFormat("sv-SE", {
          timeZone: "Asia/Ho_Chi_Minh",
        }).format(new Date()),
        r.payableSchedule,
        [],
      ),
      dueSoon: weekly.dueSoon,
      weekly,
      parties: [...customers, ...suppliers].map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        balance: p.balance,
        reason: p.risk.explanation,
      })),
    });
  }
  if (path === "ai/ask-buy")
    return askBuy(
      (body as { question: string }).question,
      cashValue.cash + cashValue.bank,
      r.dueWithin7Days,
      r.totalOutstanding,
      cashflow(
        new Intl.DateTimeFormat("sv-SE", {
          timeZone: "Asia/Ho_Chi_Minh",
        }).format(new Date()),
        r.payableSchedule,
        [],
      ),
    );
  if (path === "ai/scan") {
    const scanKind = (body as FormData).get("kind");
    const cs = await mock.listCustomers(
      scanKind === "invoice" ? { role: "supplier" } : {},
    );
    return {
      kind: scanKind,
      usedAi: false,
      warnings: ["Ảnh mẫu mô phỏng"],
      lines: cs.map((c, i) => ({
        partyName: c.name,
        partyId: c.id,
        role: c.role,
        kind: scanKind === "invoice" ? "purchase" : "credit",
        amount: c.balance || 10000,
        date: null,
        dueDate: null,
        items: [],
        confidence: i === 3 ? 0.4 : 0.95,
        note: i === 3 ? "Chữ mờ" : null,
      })),
    };
  }
  if (path === "import") {
    const ids: string[] = [];
    let parties = 0;
    for (const l of (body as ImportRequest).lines) {
      const customerId =
        l.partyId ??
        (await mock.createCustomer({ name: l.partyName, role: l.role })).id;
      if (!l.partyId) parties++;
      ids.push(
        (await mock.createEntry({ ...l, customerId, source: "manual" })).id,
      );
    }
    return {
      createdParties: parties,
      createdEntries: ids.length,
      entryIds: ids,
    };
  }
  if (path === "members") return { me: owner, members };
  if (path === "members/invite")
    return {
      code: "123456",
      url: "/join?code=123456",
      ...(body as object),
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    };
  if (path === "members/join") return { shop: await mock.getShop(), me: owner };
  if (path.startsWith("members/")) {
    const id = path.split("/")[1];
    members =
      method === "DELETE"
        ? members.filter((m) => m.id !== id)
        : members.map((m) => (m.id === id ? { ...m, ...(body as object) } : m));
    return members.find((m) => m.id === id) ?? { ok: true };
  }
  if (path === "incoming") {
    if (method === "POST") {
      const b = body as { amount: number; memo: string };
      const cs = await mock.listCustomers();
      payments.unshift({
        id: crypto.randomUUID(),
        ...b,
        receivedAt: new Date().toISOString(),
        status: "pending",
        entryId: null,
        ...matchIncoming(b.amount, b.memo, cs),
      });
    }
    return method === "GET" ? [...payments] : payments[0];
  }
  if (path.startsWith("incoming/")) {
    const p = payments.find((p) => p.id === path.split("/")[1])!;
    const customerId = (body as { customerId: string | null }).customerId;
    const entry = customerId
      ? await mock.createEntry({
          customerId,
          kind: "payment",
          amount: p.amount,
          source: "manual",
          items: [],
        })
      : null;
    p.status = customerId ? "matched" : "ignored";
    p.entryId = entry?.id ?? null;
    return { incoming: p, entry };
  }
  if (path === "weekly")
    return {
      weekStart: month + "-01",
      weekEnd: month + "-07",
      collected: 0,
      newCredit: 0,
      paidSuppliers: 0,
      collectFirst: r.collectFirst,
      dueSoon: r.payableSchedule,
      attention: [],
    };
  throw new Error("Chưa hỗ trợ đường dẫn");
}
export const round3 = {
  offers: () => request<FinanceOffer[]>("offers"),
  chat: (messages: ChatMessage[]) =>
    request<ChatResponse>("ai/chat", "POST", { messages: messages.slice(-20) }),
  cash: () => request<CashDrawer>("cash"),
  capital: () => request<CapitalSummary>("capital"),
  saveCapital: (b: UpdateCapital) => request<CapitalSummary>("capital", "PUT", b),
  saveCash: (b: { cash: number; bank: number }) =>
    request<CashDrawer>("cash", "PUT", b),
  profit: () => request<Profit>("profit"),
  profitMonth: (month: string) =>
    request<Profit>("profit?month=" + encodeURIComponent(month)),
  saveProfit: (b: {
    month: string;
    revenue: number;
    cogs: number;
    expenses: number;
  }) => request<Profit>("profit", "PUT", b),
  ask: (question: string) =>
    request<AskBuyResponse>("ai/ask-buy", "POST", { question }),
  scan: (image: File, kind: string) => {
    const f = new FormData();
    f.set("image", image);
    f.set("kind", kind);
    return request<ScanResponse>("ai/scan", "POST", f);
  },
  import: (body: ImportRequest) =>
    request<ImportResponse>("import", "POST", body),
  incoming: () => request<IncomingPayment[]>("incoming"),
  simulate: () =>
    request<IncomingPayment>("incoming", "POST", {
      amount: 330000,
      memo: "GOC PHO TT",
    }),
  confirm: (id: string, customerId: string | null) =>
    request<{ incoming: IncomingPayment; entry: Entry | null }>(
      "incoming/" + id + "/confirm",
      "POST",
      { customerId },
    ),
  members: () => request<{ me: Member; members: Member[] }>("members"),
  invite: (role: string, label: string) =>
    request<Invite>("members/invite", "POST", { role, label }),
  join: (code: string) =>
    request<{ shop: Shop; me: Member }>("members/join", "POST", { code }),
  change: (id: string, role: string) =>
    request("members/" + id, "PATCH", { role }),
  remove: (id: string) => request("members/" + id, "DELETE"),
  weekly: () => request<Weekly>("weekly"),
};
