import { buildCalendar, calendarReportTotals } from "@/lib/core/calendar";
import { buildTodoPlan, todoWeek } from "@/lib/core/todos";
import { mockTodoFinances } from "./round3";
import { z } from "zod";
import {
  CreateCustomer,
  CreateEntry,
  CreatePromise,
  UpdateShop,
  type Shop,
  type Customer,
  type CustomerSummary,
  type Entry,
  type Promise_,
  type EntryKind,
  type PartyRole,
  type Reports,
  type TodoResponse,
  type Aging,
  type Tone,
  type Statement,
  type ParseEntryResponse,
  type ReminderResponse,
  type VoidEntry,
  type DemoSeedResponse,
  type DueItem,
  type CalendarResponse,
  type LogReminder,
} from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { normalizeVi, parseAmountVi } from "@/lib/core/vi";
import { vietqrPayload } from "@/lib/core/vietqr";
export const SME_IDS = {
  coffee: "00000000-0000-4000-8000-000000000001",
  repair: "00000000-0000-4000-8000-000000000002",
  riceShop: "00000000-0000-4000-8000-000000000003",
  supplier: "00000000-0000-4000-8000-000000000007",
};
export const isIncrease = (kind: EntryKind) =>
  kind === "credit" || kind === "purchase";
export const kindLabel: Record<EntryKind, string> = {
  credit: "Khách mua chịu",
  payment: "Nhận tiền",
  purchase: "Nhập hàng chịu",
  payout: "Đã trả nhà cung cấp",
};
export function createMock(now: () => Date = () => new Date()) {
  let shop: Shop = {
    id: "demo",
    name: "Sổ mới",
    bankBin: null,
    bankAccount: null,
    bankAccountName: null,
  };
  const customers: Customer[] = [];
  const entries: Entry[] = [];
  const promises: Promise_[] = [];
  const links = new Map<string, string>();
  const iso = (days: number) =>
    new Date(now().getTime() + days * 86400000).toISOString();
  const day = (days: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
      new Date(now().getTime() + days * 86400000),
    );
  function find(id: string) {
    const c = customers.find((c) => c.id === id);
    if (!c) throw Error("Không tìm thấy đối tác");
    return c;
  }
  function schedule(id: string): DueItem[] {
    const es = entries.filter((e) => e.customerId === id && !e.voidedAt);
    let paid = es
      .filter((e) => e.kind === "payout")
      .reduce((s, e) => s + e.amount, 0);
    return es
      .filter((e) => e.kind === "purchase")
      .sort(
        (a, b) =>
          (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
          a.occurredAt.localeCompare(b.occurredAt),
      )
      .reduce<DueItem[]>((rows, e) => {
        const used = Math.min(paid, e.amount);
        paid -= used;
        const amount = e.amount - used;
        if (amount && e.dueDate) {
          const prior = rows.find((r) => r.dueDate === e.dueDate);
          if (prior) prior.amount += amount;
          else rows.push({ dueDate: e.dueDate, amount });
        }
        return rows;
      }, []);
  }
  function unpaid(id: string) {
    const es = entries.filter((e) => e.customerId === id && !e.voidedAt);
    let paid = es
      .filter((e) => !isIncrease(e.kind))
      .reduce((s, e) => s + e.amount, 0);
    return es
      .filter((e) => isIncrease(e.kind))
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
      .map((e) => {
        const used = Math.min(paid, e.amount);
        paid -= used;
        return { ...e, remaining: e.amount - used };
      })
      .filter((e) => e.remaining > 0);
  }
  function summary(c: Customer): CustomerSummary {
    const es = entries.filter((e) => e.customerId === c.id && !e.voidedAt);
    const balance = es.reduce(
      (s, e) => s + (isIncrease(e.kind) ? e.amount : -e.amount),
      0,
    );
    const oldest = unpaid(c.id)[0]?.occurredAt ?? null;
    const days = oldest
      ? Math.floor((now().getTime() - Date.parse(oldest)) / 86400000)
      : 0;
    const missed = promises.filter(
      (p) => p.customerId === c.id && p.status === "missed",
    ).length;
    const level =
      c.role === "supplier" || balance <= 0
        ? "low"
        : days > 30
          ? "high"
          : days > 7
            ? "medium"
            : "low";
    return {
      ...c,
      balance,
      nextDue: c.role === "supplier" ? (schedule(c.id)[0] ?? null) : null,
      oldestUnpaidAt: oldest,
      lastPaymentAt:
        es
          .filter((e) => !isIncrease(e.kind))
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))[0]
          ?.occurredAt ?? null,
      risk: {
        level,
        score: level === "high" ? 80 : level === "medium" ? 40 : 0,
        reasons: [
          ...(c.role === "customer" && days > 7
            ? [{ code: "overdue_days" as const, value: days }]
            : []),
          ...(missed
            ? [{ code: "missed_promises" as const, value: missed }]
            : []),
        ],
        explanation: missed
          ? `${c.name} đã lỡ hẹn thanh toán ${missed} lần.`
          : days > 7
            ? `${c.name} có khoản chưa thanh toán đã ${days} ngày.`
            : `${c.name} chưa có dấu hiệu cần lưu ý.`,
      },
    };
  }
  function add(
    index: number,
    kind: EntryKind,
    amount: number,
    days: number,
    note: string,
    dueDays?: number,
  ) {
    entries.push({
      id: crypto.randomUUID(),
      customerId: customers[index].id,
      kind,
      amount,
      items: [],
      note,
      occurredAt: iso(days),
      source: "manual",
      voidedAt: null,
      voidReason: null,
      replacesEntryId: null,
      dueDate: dueDays === undefined ? null : day(dueDays),
    });
  }
  const mock = {
    async seedDemo(): Promise<DemoSeedResponse> {
      if (customers.length)
        throw Object.assign(Error("Sổ đã có khách"), { status: 409 });
      [
        "Quán cà phê Góc Phố",
        "Tiệm sửa xe 24h",
        "Quán cơm Bình Dân",
        "Tiệm bánh Ngọt Ngào",
        "Văn phòng phẩm Sao Việt",
        "Nhà sách Tri Thức",
        "Đại lý nước giải khát Thành Công",
        "Nhà phân phối mì Sao Mai",
        "Gạo Đồng Xanh",
        "Dầu ăn Phương Nam",
      ].forEach((name, i) =>
        customers.push({
          id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
          role: i < 6 ? "customer" : "supplier",
          name,
          phone: "0901234567",
          note: null,
          createdAt: iso(-60),
        }),
      );
      add(0, "credit", 200000, -50, "Hàng tiêu dùng");
      add(0, "credit", 80000, -20, "Cà phê, sữa đặc");
      add(0, "credit", 50000, -2, "Nước uống");
      add(1, "credit", 100000, -45, "Gạo 5kg, trứng");
      add(1, "credit", 50000, -21, "Hàng tiêu dùng");
      add(1, "credit", 40000, -13, "Dầu ăn");
      add(1, "credit", 30000, -6, "Mì gói, nước ngọt");
      add(2, "credit", 80000, -20, "Hàng tiêu dùng");
      add(2, "payment", 10000, -3, "Đã nhận");
      add(3, "credit", 60000, -2, "Nguyên liệu");
      add(4, "credit", 50000, -4, "Nước uống");
      add(5, "credit", 40000, -15, "Hàng tiêu dùng");
      add(5, "payment", 40000, -1, "Đã thanh toán đủ");
      add(6, "purchase", 400000, -26, "Bia lon 4 thùng", -10);
      add(6, "payout", 400000, -20, "Đã trả lô trước");
      add(6, "purchase", 1000000, -12, "Nước suối 20 thùng", 3);
      add(6, "payout", 400000, -8, "Chuyển khoản");
      add(6, "purchase", 600000, 0, "Nước ngọt 10 thùng", 15);
      add(7, "purchase", 850000, -5, "Mì thùng", 7);
      add(8, "purchase", 600000, -2, "Gạo nhập kho", 14);
      add(9, "purchase", 300000, -10, "Dầu ăn", 2);
      add(9, "payout", 300000, -1, "Đã trả đủ");
      promises.push(
        ...[-10, -3].map((d, i) => ({
          id: `promise-coffee-${i}`,
          customerId: customers[0].id,
          amount: 50000,
          dueDate: day(d),
          status: "missed" as const,
        })),
        {
          id: "promise-rice",
          customerId: customers[2].id,
          amount: 70000,
          dueDate: day(0),
          status: "open",
        },
      );
      promises.push(
        {id:"promise-next-week", customerId:customers[1].id, amount:50000, dueDate:day(5), status:"open"},
        {id:"promise-next-month", customerId:customers[3].id, amount:30000, dueDate:day(32), status:"open"},
      );
      shop = {
        ...shop,
        name: shop.name === "Sổ mới" ? "Tạp hóa Phú Lộc" : shop.name,
        bankBin: shop.bankBin ?? "971025",
        bankAccount: shop.bankAccount ?? "PSP2633718500000117",
        bankAccountName: shop.bankAccountName ?? "PHAM DUY THAI",
      };
      links.set("demo", customers[2].id);
      return { created: 10 };
    },
    async getShop() {
      return { ...shop };
    },
    async updateShop(body: z.input<typeof UpdateShop>) {
      shop = { ...shop, ...UpdateShop.parse(body) };
      return { ...shop };
    },
    async listCustomers({
      q = "",
      sort = "balance",
      role = "customer",
    }: {
      q?: string;
      sort?: "balance" | "overdue" | "risk" | "due";
      role?: PartyRole;
    } = {}) {
      return customers
        .filter(
          (c) =>
            c.role === role && normalizeVi(c.name).includes(normalizeVi(q)),
        )
        .map(summary)
        .sort((a, b) =>
          sort === "due"
            ? (a.nextDue?.dueDate ?? "9999").localeCompare(
                b.nextDue?.dueDate ?? "9999",
              )
            : sort === "risk"
              ? b.risk.score - a.risk.score
              : sort === "overdue"
                ? (a.oldestUnpaidAt ?? "9999").localeCompare(
                    b.oldestUnpaidAt ?? "9999",
                  )
                : b.balance - a.balance,
        );
    },
    async createCustomer(body: z.input<typeof CreateCustomer>) {
      const p = CreateCustomer.parse(body);
      const c: Customer = {
        id: crypto.randomUUID(),
        ...p,
        phone: p.phone ?? null,
        note: p.note ?? null,
        createdAt: iso(0),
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
    async updateCustomer(
      id: string,
      body: Partial<z.input<typeof CreateCustomer>>,
    ) {
      const c = find(id);
      if (body.role && body.role !== c.role)
        throw Error("Không thể đổi loại đối tác đã tạo");
      Object.assign(c, body);
      return { ...c };
    },
    async createEntry(body: z.input<typeof CreateEntry>) {
      const p = CreateEntry.parse(body),
        c = find(p.customerId);
      if (
        (c.role === "customer") !==
        (p.kind === "credit" || p.kind === "payment")
      )
        throw Error("Loại giao dịch không phù hợp đối tác");
      if (p.kind !== "purchase" && p.dueDate)
        throw Error("Chỉ nhập hàng chịu có hạn trả");
      const e: Entry = {
        ...p,
        id: crypto.randomUUID(),
        note: p.note ?? null,
        occurredAt: p.occurredAt ?? iso(0),
        dueDate: p.dueDate ?? null,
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
      const replacement = body.replacement
        ? await mock.createEntry({
            ...body.replacement,
            customerId: e.customerId,
          })
        : null;
      e.voidedAt = iso(0);
      e.voidReason = body.reason;
      if (replacement) {
        replacement.replacesEntryId = id;
        Object.assign(entries.at(-1)!, replacement);
      }
      return { voided: { ...e }, replacement };
    },
    async createPromise(body: z.input<typeof CreatePromise>) {
      const p = CreatePromise.parse(body);
      if (find(p.customerId).role !== "customer")
        throw Error("Chỉ khách hàng có hẹn thanh toán");
      const row: Promise_ = { ...p, id: crypto.randomUUID(), status: "open" };
      promises.push(row);
      return { ...row };
    },
    async getShareLink(customerId: string) {
      if (find(customerId).role !== "customer")
        throw Error("Chỉ khách hàng có bản đối chiếu");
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
    async logReminder(body: z.infer<typeof LogReminder>) {
      if (find(body.customerId).role !== "customer")
        throw Error("Không gửi nhắc cho nhà cung cấp");
      return { ok: true as const };
    },
    async getTodos(refresh?: boolean): Promise<TodoResponse> {
      void refresh; // Mock data is always read fresh.
      const today = day(0);
      const [calendar, parties] = await Promise.all([
        mock.getCalendar(today, day(6)), mock.listCustomers(),
      ]);
      const plan = buildTodoPlan({
        events: [...calendar.overdue, ...calendar.events], customers: parties,
        openCustomerIds: promises.filter(p => p.status === "open").map(p => p.customerId),
        ...mockTodoFinances(), weekly: todoWeek(entries, today),
      }, today, { remind: false }); // web: không còn tính năng nhắc khách
      return { ...plan, usedAi: false, generatedAt: new Date().toISOString() };
    },
    async getCalendar(from: string, to: string): Promise<CalendarResponse> {
      const reports = await mock.getReports();
      return buildCalendar({ promises, customers: await mock.listCustomers(), payableSchedule: reports.payableSchedule, from, to, today: day(0) });
    },
    async getReports(): Promise<Reports> {
      const cs = await mock.listCustomers(),
        ss = await mock.listCustomers({ role: "supplier" });
      const age: Aging = { d0_7: 0, d8_30: 0, d31plus: 0 };
      for (const c of cs)
        for (const e of unpaid(c.id)) {
          const days = Math.floor(
            (now().getTime() - Date.parse(e.occurredAt)) / 86400000,
          );
          age[days > 30 ? "d31plus" : days > 7 ? "d8_30" : "d0_7"] +=
            e.remaining;
        }
      const payableSchedule = ss
        .flatMap((c) =>
          schedule(c.id).map((d) => ({
            ...d,
            supplierId: c.id,
            supplierName: c.name,
          })),
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      return {
        ...calendarReportTotals({ customers: cs, promises, payableSchedule, today: day(0) }),
        totalOutstanding: cs.reduce((s, c) => s + Math.max(c.balance, 0), 0),
        aging: age,
        collectFirst: cs
          .filter((c) => c.balance > 0)
          .sort((a, b) => b.risk.score - a.risk.score),
        totalPayable: ss.reduce((s, c) => s + Math.max(c.balance, 0), 0),
        dueWithin7Days: payableSchedule
          .filter((d) => d.dueDate <= day(7))
          .reduce((s, d) => s + d.amount, 0),
        payableSchedule,
      };
    },
    async parseEntry(text: string): Promise<ParseEntryResponse> {
      const t = normalizeVi(text);
      const matched = customers.filter((c) => t.includes(normalizeVi(c.name)));
      const supplier =
        matched.some((c) => c.role === "supplier") ||
        /dai ly|nha cung cap|nhap|lay hang cua/.test(t);
      const kind: EntryKind = supplier
        ? /tra|thanh toan/.test(t)
          ? "payout"
          : "purchase"
        : /tra|nhan tien|thanh toan/.test(t)
          ? "payment"
          : "credit";
      const candidates = matched.filter(
        (c) => c.role === (supplier ? "supplier" : "customer"),
      );
      const amount = parseAmountVi(text);
      return {
        parsed: {
          customerName:
            candidates[0]?.name ?? text.split(/lấy|nhập|trả|mua/)[0].trim(),
          kind,
          amount,
          items: [],
          confidence: amount ? 0.85 : 0.4,
        },
        candidates: candidates.map(({ id, name }) => ({ id, name })),
        warnings: amount ? [] : ["Chưa nhận ra số tiền. Bạn điền giúp nhé."],
        usedAi: false,
      };
    },
    async draftReminder(id: string, tone: Tone): Promise<ReminderResponse> {
      if (find(id).role !== "customer")
        throw Error("Không nhắc thanh toán nhà cung cấp");
      const { url } = await mock.getShareLink(id);
      const c = summary(find(id));
      const ending =
        tone === "gentle"
          ? "Khi thuận tiện, mong quý khách thanh toán giúp cửa hàng."
          : tone === "clear"
            ? "Mong quý khách đối chiếu và cho cửa hàng biết ngày thanh toán."
            : "Kính mong quý khách thu xếp thanh toán trong tuần này.";
      return {
        message: `Kính gửi ${c.name}, ${shop.name} gửi thông tin sổ: hiện còn ${formatVnd(c.balance)}. ${ending} Xem chi tiết: ${url}`,
        balance: c.balance,
        statementUrl: url,
        usedAi: false,
      };
    },
    async getStatement(token: string): Promise<Statement> {
      const id = links.get(token);
      if (!id) throw Error("Link không còn hiệu lực");
      const c = summary(find(id));
      if (c.role !== "customer") throw Error("Link không còn hiệu lực");
      return {
        shopName: shop.name,
        customerName: c.name,
        balance: c.balance,
        entries: entries
          .filter((e) => e.customerId === id && !e.voidedAt)
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
          .map(({ kind, amount, items, note, occurredAt }) => ({
            kind,
            amount,
            items,
            note,
            occurredAt,
          })),
        vietqr:
          shop.bankBin && shop.bankAccount && c.balance > 0
            ? {
                payload: vietqrPayload({
                  bin: shop.bankBin,
                  account: shop.bankAccount,
                  amount: c.balance,
                  memo: `${c.name} THANH TOAN`,
                }),
                bankBin: shop.bankBin,
                bankAccount: shop.bankAccount,
                bankAccountName: shop.bankAccountName,
              }
            : null,
        generatedAt: iso(0),
      };
    },
  };
  return mock;
}
export const mock = createMock();

// Round 3 mock endpoints share this ledger through lib/client/round3.ts.
// Exported separately so existing callers retain the established mock surface.
export { round3 as round3Mock } from "./round3";
