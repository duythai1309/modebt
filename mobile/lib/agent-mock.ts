import { mockHistory } from "./mock-history";
import { mockSkill } from "../shared/skills";
// Temporary typed adapter until Track A's shared agent-mock is merged.
import { randomUUID } from "expo-crypto";
import {
  AgentRequest,
  ConfirmAction,
  ConfirmPlan,
  type AgentPlan,
  type PlanResult,
  type AgentResponse,
  type AgentImageEvent,
  type ProposedAction,
  type ConfirmResult,
  type ScanDoc,
  type DocParty,
} from "../shared/contracts";
import type { createMock } from "../shared/mock";
import type { round3Mock } from "./r3-mock";
import {
  normalizeVi,
  amount as parseAmount,
  dueFromText,
  formatVnd,
  today,
  addDays,
} from "./format";
import { initialAction, validateAgentEdits } from "./agent-session";
import { parseAmountVi } from "../shared/vi";
import { monthRange, validDate, buildMockCalendar } from "./calendar";
export function mockAgentDate(text: string, now: Date): string | null {
  const q = normalizeVi(text);
  const literal = q.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  if (literal && validDate(literal)) return literal;
  const relative = dueFromText(q.replace(/\bhan\b/g, "hen"), now);
  if (relative) return relative;
  if (/cuoi thang/.test(q)) return monthRange(today(now).slice(0, 7)).to;
  const weekday = q.match(/(?:hen|han)\s+(?:thu\s*([2-7])|(chu nhat|cn))/);
  if (weekday) {
    const target = weekday[1] ? Number(weekday[1]) - 1 : 0;
    const current = new Date(today(now) + "T00:00:00Z").getUTCDay();
    return addDays((target - current + 7) % 7, now);
  }
  return null;
}
// Strip the due clause before deciding the entry kind: "hẹn thứ 6 trả"
// must not turn a sale on credit into a payment.
export function mockAgentPartyName(text: string): string {
  const main = text.split(/[,;]?\s+(?:hẹn|hạn)\b/iu)[0].trim();
  const afterOf = main.match(/(?:của|từ|cho)\s+(.+)$/iu)?.[1];
  let name =
    afterOf ??
    main.replace(
      /^(?:ghi\s+)?(?:nhắc\s+|nhập\s+|đã\s+trả\s+|nhận\s+tiền\s+|trả\s+|ghi\s+)/iu,
      "",
    );
  name = name.split(
    /\s+(?:mua\s+chịu|bán\s+chịu|mua|trả|thanh\s+toán|nhận\s+tiền)(?=\s|$)/iu,
  )[0];
  return name
    .replace(
      /\s+\d[\d.,]*(?:\s*(?:nghìn|ngàn|triệu|đồng|k|tr|đ))(?=\s|[,;.!?]|$).*$/iu,
      "",
    )
    .replace(/[,.!?;]+$/g, "")
    .trim();
}
export function createAgentMock(
  store: ReturnType<typeof createMock>,
  finance: ReturnType<typeof round3Mock>,
  now: () => Date,
) {
  type Pending = {
    action: ProposedAction;
    scope: string;
    result?: ConfirmResult;
    cancelled?: boolean;
    flight?: Promise<ConfirmResult>;
  };
  const pending = new Map<string, Pending>();
  const plans = new Map<string, { plan: AgentPlan; scope: string }>();
  const scope = async () =>
    `${(await store.getShop()).id}:${(await finance.getMembers()).me.userId}`;
  const history = mockHistory(scope);
  const reply = (
    text: string,
    extra: Partial<AgentResponse> = {},
  ): AgentResponse => ({
    reply: text,
    actions: [],
    cards: [],
    toolsUsed: [],
    // Chỉ cho e2e: giả lập server có gợi ý hỏi tiếp (window.__modebtMockSuggestions).
    suggestions: [
      ...((globalThis as { __modebtMockSuggestions?: string[] })
        .__modebtMockSuggestions ?? []),
    ],
    usedAi: false,
    ...extra,
  });
  async function own(id: string) {
    const p = pending.get(id);
    if (!p || p.scope !== (await scope()))
      throw new Error("Không tìm thấy đề xuất trong sổ này.");
    return p;
  }
  return {
    appendHistory: history.appendHistory,
    async getHistory(options?: {
      actionIds?: string[];
      scope?: { shopId: string; userId: string };
    }) {
      const r = await history.getHistory();
      const ids = new Set([
        ...(options?.actionIds ?? []),
        ...r.turns.flatMap((t) =>
          t.role === "assistant"
            ? [
                ...t.response.actions,
                ...t.response.cards.flatMap((c) =>
                  c.type === "plan" ? c.plan.items : [],
                ),
              ].map((a) => a.id)
            : [],
        ),
      ]);
      for (const id of ids) {
        if (r.actions[id]) continue;
        const p = pending.get(id);
        r.actions[id] = p?.result
          ? { status: "done", result: p.result }
          : p?.cancelled
            ? { status: "cancelled" }
            : p
              ? {
                  status:
                    Date.parse(p.action.expiresAt) <= now().getTime()
                      ? "expired"
                      : "pending",
                }
              : { status: "unavailable" };
      }
      return r;
    },
    async agentImage(
      form: FormData,
      signal?: AbortSignal,
      onEvent?: (event: AgentImageEvent) => void,
    ): Promise<AgentResponse> {
      const date =
        mockAgentDate(String(form.get("text") ?? ""), now()) ??
        addDays(15, now());
      const response = await this.agent(
        {
          messages: [
            {
              role: "user",
              text: `Nhập của Đại lý nước giải khát Thành Công 600 nghìn hạn ${date}`,
            },
          ],
          source: "text",
        },
        signal,
      );
      const final: AgentResponse = {
        ...response,
        cards: [
          {
            type: "document",
            doc: { ...mockInvoiceDoc(today(now())), pending: [] },
          },
        ],
      };
      if (onEvent) {
        const wait = () =>
          new Promise<void>((resolve, reject) => {
            if (signal?.aborted)
              return reject(new DOMException("Aborted", "AbortError"));
            const cancel = () => {
              clearTimeout(timer);
              reject(new DOMException("Aborted", "AbortError"));
            };
            const timer = setTimeout(() => {
              signal?.removeEventListener("abort", cancel);
              resolve();
            }, 1500);
            signal?.addEventListener("abort", cancel, { once: true });
          });
        await wait();
        onEvent({
          stage: "draft",
          response: {
            ...final,
            actions: final.actions.map((a) => ({
              ...a,
              id: `draft-${a.id}`,
              draft: true,
            })),
            cards: [
              {
                type: "document",
                doc: {
                  ...mockInvoiceDoc(today(now())),
                  pending: ["total", "vatAmount", "items.0.amount"],
                },
              },
            ],
          },
        });
        await wait();
        onEvent({ stage: "final", response: final });
      }
      return final;
    },
    async agent(
      body: AgentRequest,
      _signal?: AbortSignal,
    ): Promise<AgentResponse> {
      const req = AgentRequest.parse(body),
        text = req.messages.at(-1)!;
      if (text.role !== "user") throw new Error("Tin cuối cần là lời của bạn.");
      // Chỉ cho e2e/ảnh chụp: giữ trạng thái "đang nghĩ" lâu hơn (window.__modebtMockAgentDelayMs).
      const delay = Number(
        (globalThis as { __modebtMockAgentDelayMs?: number })
          .__modebtMockAgentDelayMs ?? 0,
      );
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      const q = normalizeVi(text.text);
      // Vòng 16 (như server): "Nợ X 200k" không rõ ai nợ ai → hỏi lại kèm lựa chọn bấm được.
      const bareOwe =
        /^nợ\s+(.+?)\s+(\d[\d.,]*\s*(?:k|nghìn|ngàn|triệu|đ)?)$/iu.exec(
          text.text.trim(),
        );
      if (bareOwe) {
        const who = bareOwe[1].trim();
        const amount = parseAmountVi(bareOwe[2]);
        if (amount) {
          const money = formatVnd(amount);
          const question = `Khoản ${money} với ${who} là bên nào chưa thanh toán vậy bạn?`;
          return reply(question, {
            cards: [
              {
                type: "choices",
                question,
                options: [
                  `Ghi ${who} mua chịu ${money}`,
                  `Mình còn phải trả ${who} ${money}`,
                ],
              },
            ],
            toolsUsed: ["ask_user"],
          });
        }
      }
      const report = await store.getReports();
      const customers = await store.listCustomers();
      const suppliers = await store.listCustomers({ role: "supplier" });
      const parties = [...customers, ...suppliers];
      const details = await Promise.all(
        parties.map((p) => store.getCustomer(p.id)),
      );
      const cal = buildMockCalendar({
        customers: parties,
        promises: details.flatMap((d) => d.promises),
        payableSchedule: report.payableSchedule,
        from: today(now()),
        to: addDays(30, now()),
        now: today(now()),
      });
      const cash = await finance.getCash(),
        figures = await finance.getProfit();
      const extra = mockSkill(text.text, {
        now: now().toISOString(),
        parties,
        entries: details.flatMap((d) => d.entries),
        promises: details.flatMap((d) => d.promises),
        events: [...cal.overdue, ...cal.events],
        cash,
        viewer: (await finance.getMembers()).me.role === "viewer",
        figures:
          figures.revenue === null
            ? []
            : [
                {
                  month: figures.month,
                  revenue: figures.revenue,
                  cogs: figures.cogs ?? 0,
                  expenses: figures.expenses ?? 0,
                },
              ],
      });
      if (extra) {
        for (const c of extra.cards)
          if (c.type === "plan") {
            c.plan = {
              ...c.plan,
              id: randomUUID(),
              items: c.plan.items.map((a) => ({ ...a, id: randomUUID() })),
            };
            const owner = await scope();
            plans.set(c.plan.id, { plan: c.plan, scope: owner });
            for (const a of c.plan.items)
              pending.set(a.id, { action: a, scope: owner });
          }
        return extra;
      }

      if (/ai hen|hen tra hom nay|lich hom nay/.test(q)) {
        const details = await Promise.all(
          customers.map((c) => store.getCustomer(c.id)),
        );
        const cal = buildMockCalendar({
          customers,
          promises: details.flatMap((d) => d.promises),
          payableSchedule: report.payableSchedule,
          from: today(now()),
          to: today(now()),
          now: today(now()),
        });
        return reply("Đây là các lời hẹn hôm nay theo sổ.", {
          cards: [
            {
              type: "due_list",
              title: "Khách hẹn trả hôm nay",
              items: cal.events.filter((e) => e.kind === "collect"),
            },
          ],
          toolsUsed: ["list_due"],
        });
      }
      if (/can tra.*tuan|tuan.*can tra/.test(q))
        return reply("Mình đã đối chiếu lịch trả 7 ngày tới.", {
          cards: [
            {
              type: "totals",
              title: "Cần trả trong 7 ngày",
              rows: [
                {
                  label: "Nhà cung cấp",
                  amount: report.dueWithin7Days,
                  tone: "out",
                },
              ],
            },
          ],
          toolsUsed: ["get_reports"],
        });
      if (
        /tien dang co|ngan keo|tien mat/.test(q) &&
        !/cap nhat|ghi /.test(q)
      ) {
        const c = await finance.getCash();
        return reply(c.sentence, {
          cards: [
            {
              type: "totals",
              title: "Tiền đang có",
              rows: [
                { label: "Tiền mặt", amount: c.cash },
                { label: "Tài khoản", amount: c.bank },
              ],
            },
          ],
          toolsUsed: ["get_cash"],
        });
      }
      const role = /nhap|nha cung cap|tra ncc|thanh toan nha/.test(q)
        ? "supplier"
        : "customer";
      const pool = role === "supplier" ? suppliers : customers;
      const spokenName = mockAgentPartyName(text.text);
      const nameKey = normalizeVi(spokenName);
      const exact = pool.filter((p) => normalizeVi(p.name) === nameKey);
      let found = exact;
      if (!found.length) {
        const generic = new Set([
          "anh",
          "chi",
          "co",
          "chu",
          "bac",
          "quan",
          "tiem",
          "dai",
          "ly",
        ]);
        const words = nameKey
          .split(/\s+/)
          .filter((w) => w.length > 1 && !generic.has(w));
        const scored = pool.map((p) => ({
          p,
          n: normalizeVi(p.name)
            .split(/\s+/)
            .filter((w) => words.includes(w)).length,
        }));
        const best = Math.max(0, ...scored.map((s) => s.n));
        if (best) found = scored.filter((s) => s.n === best).map((s) => s.p);
      }
      if (/so du|con bao nhieu/.test(q))
        return reply(
          found.length
            ? "Đây là số dư đối tác trong sổ."
            : "Bạn cho biết rõ tên đối tác nhé.",
          {
            cards: found.map((p) => ({ type: "party" as const, party: p })),
            toolsUsed: ["find_party"],
          },
        );
      if ((await finance.getMembers()).me.role === "viewer")
        return reply(
          "Bạn chỉ có quyền xem sổ. Mình có thể giúp tra số dư, lời hẹn và lịch trả hàng.",
        );
      const base = {
        id: randomUUID(),
        lines: [],
        candidates: [],
        warnings: [],
        expiresAt: new Date(now().getTime() + 15 * 60000).toISOString(),
      };
      let action: ProposedAction;
      if (/them khach|tao khach|them nha cung cap/.test(q)) {
        const name = text.text
          .replace(/^(?:thêm|tạo)\s+(?:khách(?: hàng)?|nhà cung cấp)\s*/iu, "")
          .trim();
        if (!name || name.length > 60)
          return reply("Bạn cho biết tên đối tác, tối đa 60 ký tự nhé.");
        action = {
          ...base,
          kind: "party",
          title: `Thêm ${name}`,
          party: { role, name, phone: null },
        };
      } else {
        const p = found[0];
        const amount = parseAmount(text.text);
        if (/nhac/.test(q)) {
          if (!p)
            return reply(
              "Mình chưa có số dư của khách này. Bạn ghi khoản hoặc thêm khách trước nhé.",
              { toolsUsed: ["find_party"] },
            );
          if (found.length > 1)
            return reply(
              "Có nhiều đối tác cùng tên. Bạn nói rõ tên đầy đủ để mình soạn lời nhắc nhé.",
              {
                cards: found.map((p) => ({ type: "party" as const, party: p })),
                toolsUsed: ["find_party"],
              },
            );
          const draft = await store.draftReminder(p.id, "gentle");
          action = {
            ...base,
            kind: "reminder",
            title: `Soạn lời nhắc ${p.name}`,
            reminder: {
              customerId: p.id,
              customerName: p.name,
              tone: "gentle",
              message: draft.message,
              balance: p.balance,
            },
          };
        } else if (/hen/.test(q) && !/ghi|mua|nhap|nhan|tra /.test(q)) {
          if (found.length !== 1 || amount <= 0)
            return reply("Bạn nói rõ tên khách và số tiền hẹn nhé.");
          const dueDate = mockAgentDate(text.text, now()) ?? addDays(3, now());
          action = {
            ...base,
            kind: "promise",
            title: `Ghi lời hẹn ${p.name}`,
            promise: {
              customerId: p.id,
              customerName: p.name,
              amount,
              dueDate,
            },
          };
        } else {
          if (amount <= 0)
            return reply(
              "Bạn cho biết số tiền cần ghi nhé. Mình chưa ghi gì vào sổ.",
            );
          if (!spokenName || spokenName.length > 60)
            return reply("Bạn nói rõ tên đối tác, tối đa 60 ký tự nhé.");
          const main = q.split(/[,;]?\s+(?:hen|han)\b/)[0];
          const kind =
            role === "supplier"
              ? /da tra|tra ncc|thanh toan/.test(main)
                ? "payout"
                : "purchase"
              : /mua chiu|ban chiu/.test(main)
                ? "credit"
                : /\btra\b|nhan tien|thanh toan/.test(main)
                  ? "payment"
                  : "credit";
          const selected = exact.length === 1 ? exact[0] : null;
          const partyName = selected?.name ?? spokenName;
          const titles = {
            credit: `Ghi ${partyName} mua chịu ${formatVnd(amount)}`,
            payment: `Nhận ${formatVnd(amount)} từ ${partyName}`,
            purchase: `Nhập hàng ${formatVnd(amount)} từ ${partyName}`,
            payout: `Trả ${formatVnd(amount)} cho ${partyName}`,
          };
          action = {
            ...base,
            kind: "entry",
            title: titles[kind],
            entry: {
              partyId: selected?.id ?? null,
              partyName,
              role,
              kind,
              amount,
              note: null,
              dueDate: ["purchase", "credit"].includes(kind)
                ? mockAgentDate(text.text, now())
                : null,
            },
            candidates:
              !selected && found.length > 0
                ? found.map((c) => ({
                    partyId: c.id,
                    name: c.name,
                    role: c.role,
                    balance: c.balance,
                  }))
                : [],
            warnings: !selected
              ? [
                  found.length
                    ? "Có tên gần giống. Bạn chọn đối tác hoặc tạo mới trước khi xác nhận."
                    : "Chưa có đối tác này. Tạo mới khi bạn xác nhận ghi sổ.",
                ]
              : [],
          };
        }
      }
      action.lines = [
        { label: "Thao tác", value: action.title },
        ...(action.entry
          ? [
              { label: "Đối tác", value: action.entry.partyName },
              { label: "Số tiền", value: formatVnd(action.entry.amount) },
            ]
          : []),
      ];
      pending.set(action.id, { action, scope: await scope() });
      return reply(
        "Bạn kiểm tra đề xuất rồi xác nhận. Mình chưa ghi gì vào sổ.",
        {
          actions: [action],
          toolsUsed: [
            action.kind === "entry"
              ? "record_entry"
              : action.kind === "party"
                ? "create_party"
                : action.kind === "promise"
                  ? "create_promise"
                  : "draft_reminder",
          ],
        },
      );
    },
    async confirmPlan(id: string, raw: ConfirmPlan): Promise<PlanResult> {
      finance.writable();
      const p = plans.get(id);
      if (!p || p.scope !== (await scope()))
        throw new Error("Không tìm thấy kế hoạch.");
      const input = ConfirmPlan.parse(raw),
        ids = p.plan.items.map((a) => a.id);
      if (
        input.itemIds.some((id) => !ids.includes(id)) ||
        Object.keys(input.edits ?? {}).some((id) => !input.itemIds.includes(id))
      )
        throw new Error("Mục không thuộc kế hoạch.");
      const results: ConfirmResult[] = [],
        failed: PlanResult["failed"] = [];
      for (const itemId of input.itemIds) {
        try {
          results.push(
            await this.confirmAction(itemId, input.edits?.[itemId] ?? {}),
          );
        } catch (e) {
          failed.push({
            itemId,
            error: e instanceof Error ? e.message : "Chưa xác nhận được.",
          });
        }
      }
      return {
        results,
        failed,
        undo: {
          entryIds: p.plan.items.flatMap((a) => {
            const r = pending.get(a.id)?.result;
            return r?.undo ? [r.undo.entryId] : [];
          }),
        },
      };
    },
    async undoPlan(id: string) {
      finance.writable();
      const p = plans.get(id);
      if (!p || p.scope !== (await scope()))
        throw new Error("Không tìm thấy kế hoạch.");
      const entryIds: string[] = [],
        failed: { entryId: string; error: string }[] = [];
      for (const a of p.plan.items) {
        const r = pending.get(a.id)?.result;
        if (r?.undo) {
          try {
            const e = (
              await store.getCustomer(r.entry!.customerId)
            ).entries.find((e) => e.id === r.undo!.entryId);
            if (!e?.voidedAt)
              await store.voidEntry(r.undo.entryId, {
                reason: "Hoàn tác kế hoạch",
              });
            entryIds.push(r.undo.entryId);
          } catch {
            failed.push({
              entryId: r.undo.entryId,
              error: "Chưa hoàn tác được.",
            });
          }
        }
      }
      return { entryIds, failed };
    },
    async confirmAction(
      id: string,
      body: ConfirmAction,
    ): Promise<ConfirmResult> {
      const p = await own(id);
      finance.writable();
      if (p.result) return p.result;
      if (p.flight) return p.flight;
      if (p.cancelled || Date.parse(p.action.expiresAt) <= now().getTime())
        throw new Error("Đề xuất đã hủy hoặc hết hạn. Bạn nói lại nhé.");
      const edits = validateAgentEdits(p.action, {
        ...initialAction(p.action).edits,
        ...ConfirmAction.parse(body),
      });
      p.flight = (async () => {
        const a = p.action;
        let result: ConfirmResult = {
          actionId: id,
          kind: a.kind,
          summary: "Đã xác nhận.",
          undo: null,
        };
        if (a.entry) {
          let partyId = edits.partyId ?? a.entry.partyId;
          if (edits.createParty) {
            if (edits.partyId) throw new Error("Chọn đối tác hoặc tạo mới.");
            const made = await store.createCustomer({
              name: a.entry.partyName,
              role: a.entry.role,
            });
            partyId = made.id;
            result.party = made;
          }
          if (
            !partyId ||
            (a.candidates.length &&
              !edits.createParty &&
              !a.candidates.some((c) => c.partyId === partyId))
          )
            throw new Error("Bạn chọn đúng đối tác trước khi ghi.");
          const c = (await store.getCustomer(partyId)).customer;
          if (c.role !== a.entry.role)
            throw new Error("Đối tác chưa đúng vai trò.");
          const dueDate =
            edits.dueDate === undefined ? a.entry.dueDate : edits.dueDate;
          const e = await store.createEntry({
            customerId: partyId,
            kind: a.entry.kind,
            amount: edits.amount ?? a.entry.amount,
            dueDate: a.entry.kind === "purchase" ? dueDate : null,
            note: a.entry.note,
            source: "voice",
          });
          await finance.stamp(e);
          const promise =
            a.entry.kind === "credit" && dueDate
              ? await store.createPromise({
                  customerId: partyId,
                  amount: e.amount,
                  dueDate,
                })
              : undefined;
          result = {
            ...result,
            summary: `Đã ghi ${formatVnd(e.amount)} · ${c.name}.`,
            entry: e,
            ...(promise ? { promise } : {}),
            undo: { entryId: e.id },
          };
        } else if (a.promise) {
          const value = await store.createPromise({
            customerId: a.promise.customerId,
            amount: edits.amount ?? a.promise.amount,
            dueDate: edits.dueDate ?? a.promise.dueDate,
          });
          result = {
            ...result,
            summary: "Đã ghi lời hẹn thanh toán.",
            promise: value,
          };
        } else if (a.reminder)
          result = {
            ...result,
            summary: "Đã soạn lời nhắc để bạn chia sẻ.",
            reminder: {
              message: edits.message ?? a.reminder.message,
              phone: (await store.getCustomer(a.reminder.customerId)).customer
                .phone,
              shareUrl: "",
            },
          };
        else if (a.party)
          result = {
            ...result,
            summary: "Đã thêm đối tác.",
            party: await store.createCustomer(a.party),
          };
        else if (a.cash)
          result = {
            ...result,
            cash: await finance.updateCash(a.cash),
            summary: "Đã cập nhật tiền mặt.",
          };
        else if (a.void) {
          await store.voidEntry(a.void.entryId, { reason: a.void.reason });
          result.summary = "Đã hủy giao dịch.";
        } else throw new Error("Thao tác mock này chưa sẵn sàng.");
        p.result = result;
        await history.recordAction(id, result);
        return result;
      })();
      try {
        return await p.flight;
      } finally {
        p.flight = undefined;
      }
    },
    async cancelAction(id: string): Promise<{ ok: true }> {
      const p = await own(id);
      if (p.flight || p.result)
        throw new Error("Thao tác đang xử lý hoặc đã hoàn tất.");
      p.cancelled = true;
      return { ok: true };
    },
  };
}

function mockInvoiceDoc(date: string): ScanDoc {
  const field = <T>(value: T | null) => ({ value, confidence: 0.99 });
  const party = (name: string, taxCode: string): DocParty => ({
    name: field(name),
    taxCode: field(taxCode),
    address: field("TP. Hồ Chí Minh"),
    phone: field(null),
    bankAccount: field(null),
  });
  return {
    docType: "vat_invoice",
    formNo: field("01GTKT0/001"),
    series: field("MC/26E"),
    invoiceNo: field("0000123"),
    issueDate: field(date),
    seller: party("Đại lý nước giải khát Thành Công", "0312345678"),
    buyer: party("Tiệm tạp hóa Modebt", "0311111111"),
    paymentMethod: field("CK"),
    items: [
      {
        name: "Nước giải khát",
        unit: "Thùng",
        qty: 2,
        unitPrice: 277778,
        amount: 555556,
        confidence: 0.99,
        note: null,
      },
    ],
    subtotal: field(555556),
    nonTaxable: field(0),
    vatRate: field(0.08),
    vatAmount: field(44444),
    total: field(600000),
    totalInWords: field("Sáu trăm nghìn đồng"),
    handwritten: false,
    ledgerRole: "supplier",
    checks: [
      "items_sum",
      "vat_math",
      "total_math",
      "words_match",
      "date_valid",
      "tax_code_valid",
    ].map((rule) => ({
      rule: rule as ScanDoc["checks"][number]["rule"],
      ok: true,
      detail: "Khớp dữ liệu mẫu",
    })),
  };
}
