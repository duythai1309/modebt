import { randomUUID } from "expo-crypto";
import { z } from "zod";
import {
  ImportRequest,
  UpdateCash,
  UpdateProfit,
  AskBuyRequest,
  SimulateIncoming,
  ConfirmIncoming,
  CreateInvite,
  JoinShop,
  type CashDrawer,
  type Profit,
  type AskBuyResponse,
  type IncomingPayment,
  type Weekly,
  type Member,
  type MemberRole,
  type Invite,
  type ScanKind,
  type ScanResponse,
  type Entry,
  type CashflowDay,
} from "../shared/contracts";
import { addDays, today, amount, formatVnd, normalizeVi } from "./format";
import { createMock } from "../shared/mock";
type Store = ReturnType<typeof createMock>;
const sharedInvites = new Map<
  string,
  {
    invite: Invite;
    used: boolean;
    shop: Awaited<ReturnType<Store["getShop"]>>;
    add: (m: Member) => void;
  }
>();
export function round3Mock(store: Store, now: () => Date) {
  const owner: Member = {
    id: randomUUID(),
    userId: "mock-owner",
    label: "Máy chủ tiệm",
    role: "owner",
    joinedAt: now().toISOString(),
    lastSeenAt: now().toISOString(),
  };
  let me = owner;
  let members: Member[] = [owner];
  let cash: { cash: number; bank: number; updatedAt: string | null } = {
    cash: 0,
    bank: 0,
    updatedAt: null,
  };
  const figures = new Map<string, z.infer<typeof UpdateProfit>>();
  const incoming: IncomingPayment[] = [];
  const invites = new Map<string, Invite>();
  let seeded = false;
  const month = () => today(now()).slice(0, 7);
  const role = () => me.role;
  function writable() {
    if (role() === "viewer") throw new Error("Bạn chỉ có quyền xem sổ.");
  }
  function ownerOnly() {
    if (role() !== "owner")
      throw new Error("Chỉ chủ tiệm được thực hiện thao tác này.");
  }
  function profitFor(m: string): Profit {
    const f = figures.get(m);
    const before = new Date(m + "-01T05:00:00Z");
    before.setUTCMonth(before.getUTCMonth() - 1);
    const prev = figures.get(before.toISOString().slice(0, 7));
    const p = f ? f.revenue - f.cogs - f.expenses : null;
    return {
      month: m,
      revenue: f?.revenue ?? null,
      cogs: f?.cogs ?? null,
      expenses: f?.expenses ?? null,
      profit: p,
      previousProfit: prev ? prev.revenue - prev.cogs - prev.expenses : null,
      sentence:
        p === null
          ? `Chưa có số liệu tháng ${Number(m.slice(5))}`
          : `Tháng ${Number(m.slice(5))} tiệm ${p < 0 ? "lỗ" : "lời"} khoảng ${formatVnd(Math.abs(p))}`,
    };
  }
  async function drawer(): Promise<CashDrawer> {
    const r = await store.getReports();
    const total = cash.cash + cash.bank;
    const reserve = Math.min(total, r.totalPayable);
    const profit = Math.max(
      0,
      Math.min(
        seeded ? 500000 : (profitFor(month()).profit ?? 0),
        profitFor(month()).profit ?? 0,
        total - reserve,
      ),
    );
    return {
      ...cash,
      total,
      reserveForSuppliers: reserve,
      dueWithin7Days: r.dueWithin7Days,
      profitEstimate: profit,
      capital: total - reserve - profit,
      shortfall: Math.max(0, r.totalPayable - total),
      sentence: `Tiền đang có ${formatVnd(total)}, trong đó ${formatVnd(reserve)} dành trả nhà cung cấp.`,
    };
  }
  async function seed() {
    writable();
    const result = await store.seedDemo();
    seeded = true;
    cash = { cash: 1800000, bank: 2400000, updatedAt: now().toISOString() };
    figures.set(month(), {
      month: month(),
      revenue: 62400000,
      cogs: 53000000,
      expenses: 3100000,
    });
    members = [
      owner,
      {
        ...owner,
        id: randomUUID(),
        userId: "mock-editor",
        label: "Máy của con",
        role: "editor",
      },
      {
        ...owner,
        id: randomUUID(),
        userId: "mock-viewer",
        label: "Máy quầy 2",
        role: "viewer",
      },
    ];
    const sao = (await store.listCustomers({ role: "supplier" })).find(
      (c) => c.name === "Nhà phân phối mì Sao Mai",
    );
    if (sao) {
      const entry = (await store.getCustomer(sao.id)).entries.find(
        (e) => e.kind === "purchase",
      );
      if (entry) entry.createdByLabel = "Máy của con";
    }
    await simulate({ amount: 330000, memo: "GOC PHO TT" });
    await simulate({ amount: 150000, memo: "CK" });
    return result;
  }
  async function simulate(body: z.input<typeof SimulateIncoming>) {
    writable();
    const p = SimulateIncoming.parse(body);
    const cs = await store.listCustomers({ role: "customer" });
    const memo = normalizeVi(p.memo);
    const exact = cs.filter(
      (c) =>
        c.balance > 0 &&
        normalizeVi(c.name)
          .split(" ")
          .filter((w) => w.length > 2 && memo.includes(w)).length >= 2,
    );
    const candidates = (
      exact.length
        ? exact
        : cs.filter((c) =>
            ["Tiệm sửa xe 24h", "Tiệm bánh Ngọt Ngào"].includes(c.name),
          )
    ).map((c) => ({
      customerId: c.id,
      name: c.name,
      balance: c.balance,
      score: exact.length === 1 ? 0.95 : 0.4,
    }));
    const row: IncomingPayment = {
      id: randomUUID(),
      ...p,
      receivedAt: now().toISOString(),
      status: "pending",
      confident:
        candidates.length === 1 &&
        candidates[0].score >= 0.8 &&
        p.amount <= candidates[0].balance,
      candidates,
      entryId: null,
    };
    incoming.push(row);
    return row;
  }
  async function days(): Promise<CashflowDay[]> {
    const r = await store.getReports();
    const cs = await store.listCustomers();
    const details = await Promise.all(cs.map((c) => store.getCustomer(c.id)));
    return Array.from({ length: 14 }, (_, i) => {
      const date = addDays(i + 1, now());
      return {
        date,
        outflow: r.payableSchedule
          .filter((d) => d.dueDate === date)
          .reduce((s, d) => s + d.amount, 0),
        inflow: details
          .flatMap((d) => d.promises)
          .filter((p) => p.status === "open" && p.dueDate === date)
          .reduce((s, p) => s + p.amount, 0),
      };
    });
  }
  async function stamp(e: Entry, source: Entry["source"] = e.source) {
    e.source = source;
    e.createdByLabel = me.label;
    const stored = (await store.getCustomer(e.customerId)).entries.find(
      (row) => row.id === e.id,
    );
    if (stored) Object.assign(stored, { source, createdByLabel: me.label });
    return e;
  }
  const api = {
    stamp,
    seedDemo: seed,
    async scan(_image: FormData, kind: ScanKind): Promise<ScanResponse> {
      writable();
      const cs = await store.listCustomers({
        role: kind === "book" ? "customer" : "supplier",
      });
      if (kind === "invoice") {
        const c = cs.find((c) => c.name === "Nhà phân phối mì Sao Mai");
        return {
          kind,
          usedAi: false,
          warnings: [],
          lines: [
            {
              partyName: c?.name ?? "Nhà phân phối mì Sao Mai",
              partyId: c?.id ?? null,
              role: "supplier",
              kind: "purchase",
              amount: 850000,
              date: today(now()),
              dueDate: addDays(7, now()),
              items: [
                { name: "Mì tôm chua cay", qty: 1, unitPrice: 250000 },
                { name: "Mì bò", qty: 1, unitPrice: 200000 },
                { name: "Mì gà", qty: 1, unitPrice: 200000 },
                { name: "Mì chay", qty: 1, unitPrice: 200000 },
              ],
              confidence: 0.93,
              note: null,
            },
          ],
        };
      }
      return {
        kind,
        usedAi: false,
        warnings: [
          "Một dòng chữ mờ cần bạn đối chiếu. Khoản 0đ không đưa vào sổ.",
        ],
        lines: cs.map((c) => ({
          partyId: c.id,
          partyName: c.name,
          role: "customer",
          kind: "credit",
          amount: c.balance,
          date: today(now()),
          dueDate: null,
          items: [],
          confidence: c.name.includes("Ngọt Ngào") ? 0.45 : 0.95,
          note: c.name.includes("Ngọt Ngào") ? "Chữ mờ" : null,
        })),
      };
    },
    async importEntries(body: z.input<typeof ImportRequest>) {
      writable();
      const p = ImportRequest.parse(body);
      let parties = [
        ...(await store.listCustomers()),
        ...(await store.listCustomers({ role: "supplier" })),
      ];
      for (const l of p.lines) {
        if ((l.role === "supplier") !== ["purchase", "payout"].includes(l.kind))
          throw new Error("Loại khoản không đúng vai trò.");
        if (
          l.partyId &&
          !parties.some((c) => c.id === l.partyId && c.role === l.role)
        )
          throw new Error("Đối tác không đúng vai trò.");
        if (l.kind !== "purchase" && l.dueDate)
          throw new Error("Chỉ nhập hàng chịu có hạn trả.");
      }
      let createdParties = 0;
      const entryIds: string[] = [];
      for (const l of p.lines) {
        let c = parties.find((c) =>
          l.partyId
            ? c.id === l.partyId
            : c.role === l.role &&
              normalizeVi(c.name) === normalizeVi(l.partyName),
        );
        if (!c) {
          const made = await store.createCustomer({
            name: l.partyName,
            role: l.role,
          });
          c = (await store.getCustomer(made.id)).customer;
          parties.push(c);
          createdParties++;
        }
        const e = await store.createEntry({
          customerId: c.id,
          kind: l.kind,
          amount: l.amount,
          items: l.items,
          note: l.note,
          occurredAt: l.occurredAt,
          dueDate: l.dueDate,
          source: "manual",
        });
        await stamp(e, "scan");
        entryIds.push(e.id);
      }
      return { createdParties, createdEntries: entryIds.length, entryIds };
    },
    getCash: drawer,
    async updateCash(body: z.infer<typeof UpdateCash>) {
      writable();
      cash = { ...UpdateCash.parse(body), updatedAt: now().toISOString() };
      return drawer();
    },
    async getProfit(m = month()) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))
        throw new Error("Tháng dùng YYYY-MM.");
      return profitFor(m);
    },
    async updateProfit(body: z.infer<typeof UpdateProfit>) {
      writable();
      const p = UpdateProfit.parse(body);
      figures.set(p.month, p);
      return profitFor(p.month);
    },
    async askBuy(body: z.infer<typeof AskBuyRequest>): Promise<AskBuyResponse> {
      const p = AskBuyRequest.parse(body);
      const requested = amount(p.question) || null;
      const r = await store.getReports();
      const c = await drawer();
      const priority = r.collectFirst
        .slice(0, 2)
        .reduce((s, c) => s + c.balance, 0);
      const conditional = Math.max(
        0,
        Math.floor((c.total - r.dueWithin7Days + priority) / 1000000) * 1000000,
      );
      const suggested =
        requested === null ? null : Math.min(requested, conditional);
      return {
        verdict:
          suggested === 0
            ? "no"
            : requested !== null && suggested === requested
              ? "yes"
              : "partial",
        requestedAmount: requested,
        suggestedAmount: suggested,
        headline:
          requested === null
            ? "Bạn cho biết số tiền dự kiến nhé."
            : suggested === requested
              ? "Có thể cân nhắc khoản nhập này"
              : `Chưa nên nhập đủ ${formatVnd(requested)} ngay`,
        reasons: [
          `Tiền đang có ${formatVnd(c.total)}.`,
          `${formatVnd(r.dueWithin7Days)} đến hạn trả trong 7 ngày.`,
          `Khách còn ${formatVnd(r.totalOutstanding)}; nên liên hệ ${formatVnd(priority)} trước. Chỉ cân nhắc ${formatVnd(suggested ?? 0)} khi thu được khoản này và trả đúng hạn.`,
        ],
        cashflow: await days(),
        paylaterSuggested:
          requested !== null && suggested !== null && requested > suggested,
        usedAi: false,
      };
    },
    async getIncoming(status: "pending" | "matched" | "ignored" = "pending") {
      return incoming.filter((i) => i.status === status);
    },
    simulateIncoming: simulate,
    async confirmIncoming(id: string, body: z.infer<typeof ConfirmIncoming>) {
      writable();
      const p = ConfirmIncoming.parse(body);
      const row = incoming.find((i) => i.id === id);
      if (!row || row.status !== "pending")
        throw new Error("Khoản này đã xử lý hoặc không còn.");
      let entry: Entry | null = null;
      if (p.customerId) {
        const c = (await store.getCustomer(p.customerId)).customer;
        if (c.role !== "customer") throw new Error("Chọn khách hàng.");
        entry = await store.createEntry({
          customerId: c.id,
          kind: "payment",
          amount: row.amount,
          note: row.memo,
          source: "manual",
        });
        await stamp(entry, "bank");
        row.entryId = entry.id;
        row.status = "matched";
      } else row.status = "ignored";
      return { incoming: row, entry };
    },
    async getWeekly(): Promise<Weekly> {
      const r = await store.getReports();
      const date = new Date(today(now()) + "T05:00:00Z");
      const offset = (date.getUTCDay() + 6) % 7;
      const weekStart = addDays(-offset, now()),
        weekEnd = addDays(6 - offset, now());
      const cs = [
        ...(await store.listCustomers()),
        ...(await store.listCustomers({ role: "supplier" })),
      ];
      const es = (await Promise.all(cs.map((c) => store.getCustomer(c.id))))
        .flatMap((d) => d.entries)
        .filter(
          (e) =>
            !e.voidedAt &&
            today(new Date(e.occurredAt)) >= weekStart &&
            today(new Date(e.occurredAt)) <= weekEnd,
        );
      const sum = (kind: string) =>
        es.filter((e) => e.kind === kind).reduce((s, e) => s + e.amount, 0);
      return {
        weekStart,
        weekEnd,
        collected: sum("payment"),
        newCredit: sum("credit"),
        paidSuppliers: sum("payout"),
        collectFirst: r.collectFirst.slice(0, 2),
        dueSoon: r.payableSchedule.filter(
          (d) => d.dueDate <= addDays(7, now()),
        ),
        attention: seeded
          ? cs
              .filter((c) =>
                [
                  "Tiệm bánh Ngọt Ngào",
                  "Đại lý nước giải khát Thành Công",
                  "Tiệm sửa xe 24h",
                ].includes(c.name),
              )
              .map((c, i) => ({
                customerId: c.id,
                name: c.name,
                text: [
                  "Đối chiếu dòng sổ chữ mờ",
                  "Kiểm tra hạn trả phiếu giao hàng",
                  "Chọn khách cho khoản chuyển CK",
                ][i],
              }))
          : [],
      };
    },
    async getMembers() {
      const testUser = typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname) && window.localStorage.getItem("modebt:mock-history-test-scope")
        ? (globalThis as { __modebtMockUserId?: string }).__modebtMockUserId : undefined;
      return { me: testUser ? { ...me, userId: testUser } : me, members: [...members] };
    },
    async createInvite(body: z.infer<typeof CreateInvite>) {
      ownerOnly();
      const p = CreateInvite.parse(body);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const invite: Invite = {
        ...p,
        code,
        url: `https://tomorrow.io.vn/join?code=${code}`,
        expiresAt: new Date(now().getTime() + 86400000).toISOString(),
      };
      invites.set(code, invite);
      sharedInvites.set(code, {
        invite,
        used: false,
        shop: await store.getShop(),
        add: (m) => members.push(m),
      });
      return invite;
    },
    async updateMember(id: string, body: { role: MemberRole }) {
      ownerOnly();
      const m = members.find((m) => m.id === id);
      if (!m || m.role === "owner" || !["viewer", "editor"].includes(body.role))
        throw new Error("Không thể đổi quyền chủ tiệm.");
      m.role = body.role;
      return m;
    },
    async removeMember(id: string) {
      ownerOnly();
      const m = members.find((m) => m.id === id);
      if (!m || m.role === "owner") throw new Error("Không thể xóa chủ tiệm.");
      members = members.filter((m) => m.id !== id);
      return { ok: true as const };
    },
    async joinShop(body: z.infer<typeof JoinShop>) {
      const p = JoinShop.parse(body);
      if (
        (await store.listCustomers()).length ||
        (await store.listCustomers({ role: "supplier" })).length
      )
        throw new Error("Sổ hiện tại có dữ liệu. Không thể chuyển sổ.");
      const shared = sharedInvites.get(p.code);
      if (
        shared &&
        (shared.used || Date.parse(shared.invite.expiresAt) <= now().getTime())
      )
        throw new Error("Mã đã dùng hoặc hết hạn.");
      if (!shared && !["246810", "135790"].includes(p.code))
        throw new Error("Mã không đúng hoặc đã hết hạn.");
      await seed();
      me = {
        ...owner,
        id: randomUUID(),
        userId: "mock-joined",
        label: "Máy mới",
        role:
          shared?.invite.role ?? (p.code === "135790" ? "viewer" : "editor"),
      };
      members.push(me);
      if (shared) {
        shared.used = true;
        shared.add(me);
        await store.updateShop({
          name: shared.shop.name,
          bankBin: shared.shop.bankBin,
          bankAccount: shared.shop.bankAccount,
          bankAccountName: shared.shop.bankAccountName,
        });
      }
      return { shop: await store.getShop(), me };
    },
    writable,
    ownerOnly,
    async voidEntry(id: string, body: { reason: string }) {
      writable();
      const r = await store.voidEntry(id, body);
      const i = incoming.find((i) => i.entryId === id);
      if (i) {
        i.status = "pending";
        i.entryId = null;
      }
      return r;
    },
  };
  return api;
}
