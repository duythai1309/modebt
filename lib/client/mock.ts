import type {
  Shop,
  Customer,
  CustomerSummary,
  Entry,
  Promise_,
  CreateCustomer,
  CreateEntry,
  VoidEntry,
  CreatePromise,
  UpdateShop,
  Tone,
  Statement,
  ParseEntryResponse,
  ReminderResponse,
} from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { vietqrPayload } from "@/lib/core/vietqr";
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();
const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
let shop: Shop = {
  id: "demo",
  name: "Sổ của tiệm",
  bankBin: null,
  bankAccount: null,
  bankAccountName: null,
};
const customers: Customer[] = [];
const entries: Entry[] = [];
const promises: Promise_[] = [];
const links = new Map<string, string>();
function summary(c: Customer): CustomerSummary {
  const es = entries.filter((e) => e.customerId === c.id && !e.voidedAt);
  const balance = es.reduce(
    (v, e) => v + (e.kind === "credit" ? e.amount : -e.amount),
    0,
  );
  const oldest =
    balance > 0
      ? es
          .filter((e) => e.kind === "credit")
          .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))[0]
          ?.occurredAt
      : null;
  const days = oldest
    ? Math.floor((Date.now() - Date.parse(oldest)) / 86400000)
    : 0;
  const level = days > 30 ? "high" : days > 7 ? "medium" : "low";
  return {
    ...c,
    balance,
    oldestUnpaidAt: oldest ?? null,
    lastPaymentAt: es.findLast((e) => e.kind === "payment")?.occurredAt ?? null,
    risk: {
      score: level === "high" ? 75 : level === "medium" ? 40 : 0,
      level,
      reasons: days > 7 ? [{ code: "overdue_days", value: days }] : [],
      explanation:
        days > 7
          ? `${c.name} có khoản nợ đã ${days} ngày.`
          : `${c.name} chưa có dấu hiệu rủi ro.`,
    },
  };
}
function find(id: string) {
  const c = customers.find((c) => c.id === id);
  if (!c) throw Error("Không tìm thấy khách");
  return c;
}
export const mock = {
  async seedDemo(): Promise<import("@/lib/contracts").DemoSeedResponse> {
    if (customers.length)
      throw Object.assign(new Error("Sổ đã có khách"), { status: 409 });
    customers.push(
      ...["Chị Lan", "Anh Tuấn", "Cô Hoa", "Em Minh", "Chú Bảy", "Bác Năm"].map(
        (name, i) => ({
          id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
          name,
          phone: i === 3 ? null : "0901234567",
          note: null,
          createdAt: ago(50),
        }),
      ),
    );
    entries.push(
      ...customers
        .filter((_, i) => i !== 3)
        .map((c, i) => ({
          id: `seed-${i}`,
          customerId: c.id,
          kind: "credit" as const,
          amount: [185000, 1250000, 65000, 780000, 40000][i],
          items: [],
          note: "Tiền hàng",
          occurredAt: ago([18, 45, 3, 38, 5][i]),
          source: "manual" as const,
          voidedAt: null,
          voidReason: null,
          replacesEntryId: null,
        })),
    );
    shop = {
      ...shop,
      name: shop.name === "Sổ của tiệm" ? "Tạp hóa Cô Ba" : shop.name,
      bankBin: shop.bankBin ?? "970422",
      bankAccount: shop.bankAccount ?? "0123456789",
      bankAccountName: shop.bankAccountName ?? "NGUYEN THI BA",
    };
    promises.push({
      id: "promise-demo",
      customerId: customers[0].id,
      amount: 85000,
      dueDate: ago(2).slice(0, 10),
      status: "missed",
    });
    links.set("demo", customers[0].id);
    return { created: customers.length };
  },
  async getShop() {
    return { ...shop };
  },
  async updateShop(body: UpdateShop) {
    shop = { ...shop, ...body };
    return { ...shop };
  },
  async listCustomers({
    q = "",
    sort = "balance",
  }: {
    q?: string;
    sort?: "balance" | "overdue" | "risk";
  } = {}) {
    return customers
      .filter((c) => norm(c.name).includes(norm(q)))
      .map(summary)
      .sort((a, b) =>
        sort === "risk"
          ? b.risk.score - a.risk.score
          : sort === "overdue"
            ? (a.oldestUnpaidAt ?? "z").localeCompare(b.oldestUnpaidAt ?? "z")
            : b.balance - a.balance,
      );
  },
  async createCustomer(body: CreateCustomer) {
    const c: Customer = {
      id: crypto.randomUUID(),
      name: body.name,
      phone: body.phone ?? null,
      note: body.note ?? null,
      createdAt: ago(0),
    };
    customers.push(c);
    return { ...c };
  },
  async getCustomer(id: string) {
    return {
      customer: summary(find(id)),
      entries: entries
        .filter((e) => e.customerId === id)
        .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
      promises: promises.filter((p) => p.customerId === id),
    };
  },
  async updateCustomer(id: string, body: Partial<CreateCustomer>) {
    Object.assign(find(id), body);
    return { ...find(id) };
  },
  async createEntry(body: CreateEntry) {
    find(body.customerId);
    if (!Number.isSafeInteger(body.amount) || body.amount <= 0)
      throw Error("Số tiền phải lớn hơn 0");
    const e: Entry = {
      ...body,
      id: crypto.randomUUID(),
      note: body.note ?? null,
      occurredAt: body.occurredAt ?? ago(0),
      voidedAt: null,
      voidReason: null,
      replacesEntryId: null,
    };
    entries.push(e);
    return { ...e };
  },
  async voidEntry(id: string, body: VoidEntry) {
    const e = entries.find((e) => e.id === id);
    if (!e || e.voidedAt) throw Error("Giao dịch không còn hiệu lực");
    if (!body.reason.trim()) throw Error("Cần lý do hủy");
    e.voidedAt = ago(0);
    e.voidReason = body.reason;
    const replacement = body.replacement
      ? await mock.createEntry({
          ...body.replacement,
          customerId: e.customerId,
        })
      : null;
    if (replacement) {
      replacement.replacesEntryId = id;
      Object.assign(entries.at(-1)!, replacement);
    }
    return { voided: { ...e }, replacement };
  },
  async createPromise(body: CreatePromise) {
    const p: Promise_ = { ...body, id: crypto.randomUUID(), status: "open" };
    promises.push(p);
    return p;
  },
  async getShareLink(customerId: string) {
    find(customerId);
    const token =
      [...links].find(([, id]) => id === customerId)?.[0] ??
      crypto.randomUUID();
    links.set(token, customerId);
    return {
      token,
      url: `${typeof window === "undefined" ? "http://localhost:3101" : window.location.origin}/s/${token}`,
    };
  },
  async revokeShareLink(token: string) {
    links.delete(token);
    return { ok: true as const };
  },
  async logReminder(
    _body: import("zod").infer<typeof import("@/lib/contracts").LogReminder>,
  ) {
    void _body;
    return { ok: true as const };
  },
  async getReports() {
    const cs = await mock.listCustomers();
    const aging = { d0_7: 0, d8_30: 0, d31plus: 0 };
    for (const c of cs) {
      const d = c.oldestUnpaidAt
        ? (Date.now() - Date.parse(c.oldestUnpaidAt)) / 86400000
        : 0;
      aging[d > 30 ? "d31plus" : d > 7 ? "d8_30" : "d0_7"] += Math.max(
        0,
        c.balance,
      );
    }
    return {
      totalOutstanding: cs.reduce((s, c) => s + Math.max(c.balance, 0), 0),
      aging,
      collectFirst: cs
        .filter((c) => c.balance > 0)
        .sort((a, b) => b.risk.score - a.risk.score),
    };
  },
  async parseEntry(text: string): Promise<ParseEntryResponse> {
    const amount = text.match(/(\d+)\s*k/i);
    const candidates = customers.filter((c) =>
      norm(text).includes(norm(c.name)),
    );
    return {
      parsed: {
        customerName: candidates[0]?.name ?? text.split(/lấy|nợ|trả/)[0].trim(),
        kind: /trả|nhận/.test(text) ? "payment" : "credit",
        amount: amount ? Number(amount[1]) * 1000 : null,
        items: [],
        confidence: amount ? 0.8 : 0.4,
      },
      candidates: candidates.map(({ id, name }) => ({ id, name })),
      warnings: amount ? [] : ["Chưa nhận ra số tiền, bạn điền giúp nhé."],
      usedAi: false,
    };
  },
  async draftReminder(id: string, tone: Tone): Promise<ReminderResponse> {
    const { url } = await mock.getShareLink(id);
    const c = (await mock.getCustomer(id)).customer;
    return {
      message: `${shop.name} ${tone === "gentle" ? "nhắn nhẹ" : tone === "clear" ? "xin nhắc" : "mong sớm nhận thanh toán từ"} ${c.name}: còn nợ ${formatVnd(c.balance)}. Bạn xem sổ và mã QR tại ${url}. Cảm ơn bạn!`,
      balance: c.balance,
      statementUrl: url,
      usedAi: false,
    };
  },
  async getStatement(token: string): Promise<Statement> {
    const id = links.get(token);
    if (!id) throw Error("Link không còn hiệu lực");
    const c = summary(find(id));
    return {
      shopName: shop.name,
      customerName: c.name,
      balance: c.balance,
      entries: entries
        .filter((e) => e.customerId === id && !e.voidedAt)
        .toSorted((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
      vietqr:
        shop.bankBin && shop.bankAccount && c.balance > 0
          ? {
              payload: vietqrPayload({
                bin: shop.bankBin,
                account: shop.bankAccount,
                amount: c.balance,
                memo: `TRA NO ${c.name.replace(/^(anh|chị|cô|em|chú|bác)\s+/i, "")}`,
              }),
              bankBin: shop.bankBin,
              bankAccount: shop.bankAccount,
              bankAccountName: shop.bankAccountName,
            }
          : null,
      generatedAt: ago(0),
    };
  },
};
