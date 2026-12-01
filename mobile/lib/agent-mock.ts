// Temporary typed adapter until Track A's shared agent-mock is merged.
import { randomUUID } from "expo-crypto";
import {
  AgentRequest,
  ConfirmAction,
  type AgentResponse,
  type ProposedAction,
  type ConfirmResult,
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
  const scope = async () =>
    `${(await store.getShop()).id}:${(await finance.getMembers()).me.userId}`;
  const reply = (
    text: string,
    extra: Partial<AgentResponse> = {},
  ): AgentResponse => ({
    reply: text,
    actions: [],
    cards: [],
    toolsUsed: [],
    suggestions: [
      "Hôm nay ai hẹn trả?",
      "Tuần này cần trả bao nhiêu?",
      "Tiền đang có bao nhiêu?",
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
    async agent(
      body: AgentRequest,
      _signal?: AbortSignal,
    ): Promise<AgentResponse> {
      const req = AgentRequest.parse(body),
        text = req.messages.at(-1)!;
      if (text.role !== "user") throw new Error("Tin cuối cần là lời của bạn.");
      const q = normalizeVi(text.text);
      const report = await store.getReports();
      const customers = await store.listCustomers();
      const suppliers = await store.listCustomers({ role: "supplier" });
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
      let found = pool.filter((p) => q.includes(normalizeVi(p.name)));
      if (!found.length) {
        const words = q
          .split(/\s+/)
          .filter(
            (w) =>
              w.length > 2 &&
              ![
                "nhac",
                "ghi",
                "tien",
                "hom",
                "nay",
                "tra",
                "nhan",
                "ngay",
                "hang",
                "nhap",
                "thanh",
                "toan",
                "khach",
                "thung",
                "han",
              ].includes(w),
          );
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
        if (!found.length)
          return reply(
            "Mình chưa tìm thấy đối tác. Bạn cho biết rõ tên hoặc nói thêm khách mới nhé.",
            { toolsUsed: ["find_party"] },
          );
        const p = found[0];
        const amount = parseAmount(text.text);
        if (/nhac/.test(q)) {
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
          if (found.length > 1 || amount <= 0)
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
          const kind =
            role === "supplier"
              ? /da tra|tra ncc|thanh toan/.test(q)
                ? "payout"
                : "purchase"
              : /tra|nhan tien|thanh toan/.test(q)
                ? "payment"
                : "credit";
          action = {
            ...base,
            kind: "entry",
            title: `Kiểm tra khoản ${formatVnd(amount)}`,
            entry: {
              partyId: found.length === 1 ? p.id : null,
              partyName: found.length === 1 ? p.name : "Chọn đối tác",
              role,
              kind,
              amount,
              note: null,
              dueDate:
                kind === "purchase" ? mockAgentDate(text.text, now()) : null,
            },
            candidates:
              found.length > 1
                ? found.map((c) => ({
                    partyId: c.id,
                    name: c.name,
                    role: c.role,
                    balance: c.balance,
                  }))
                : [],
            warnings:
              found.length > 1
                ? ["Có nhiều đối tác phù hợp. Bạn chọn trước khi xác nhận."]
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
            if (a.entry.partyName === "Chọn đối tác")
              throw new Error(
                "Bạn nói tên đối tác mới trong một yêu cầu riêng nhé.",
              );
            if (edits.partyId) throw new Error("Chọn đối tác hoặc tạo mới.");
            const made = await store.createCustomer({
              name: a.entry.partyName,
              role: a.entry.role,
            });
            partyId = made.id;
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
          const e = await store.createEntry({
            customerId: partyId,
            kind: a.entry.kind,
            amount: edits.amount ?? a.entry.amount,
            dueDate:
              edits.dueDate === undefined ? a.entry.dueDate : edits.dueDate,
            note: a.entry.note,
            source: "voice",
          });
          await finance.stamp(e);
          result = {
            ...result,
            summary: `Đã ghi ${formatVnd(e.amount)} · ${c.name}.`,
            entry: e,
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
        else throw new Error("Thao tác mock này chưa sẵn sàng.");
        p.result = result;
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
