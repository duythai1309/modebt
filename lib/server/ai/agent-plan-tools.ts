import { z } from "zod";
import {
  CreateCustomer,
  CreatePromise,
  LogReminder,
  UpdateCash,
  VoidEntry,
  EntryKind,
  PositiveVnd,
  type AgentRequest,
  type AgentResponse,
  type AgentToolName,
  type ProposedAction,
} from "@/lib/contracts";
import {
  action,
  codeNames,
  plan,
  promptNames,
  readSchemas,
  readTool,
  runCodeSkill,
  SkillArgs,
  round14Intent,
} from "@/lib/core/skills";
import type { AgentContext } from "@/lib/core/agent-mock";
import { agentReply, agentDate } from "@/lib/core/agent-mock";
import { normalizeVi, parseAmountVi } from "@/lib/core/vi";
import { calendarToday } from "@/lib/core/calendar";
import { statedNumbers } from "@/lib/core/number-guard";
import { formatVnd } from "@/lib/core/format";
import type { ShopContext } from "../store";
import { verifiedWording } from "./persona";
import { loadSkill, promptSkills } from "./skills";
import { momoProducts, momoSchema, MOMO_DESCRIPTION } from "./momo-products";
const write = z.enum([
  "record_entry",
  "create_promise",
  "draft_reminder",
  "create_party",
  "update_cash",
  "void_entry",
]);
const EntryParams = z.strictObject({
  partyId: z.uuid(),
  kind: EntryKind,
  amount: PositiveVnd,
  note: z.string().max(200).nullable().default(null),
  dueDate: z.iso.date().nullable().default(null),
});
export const PlanItem = z.union([
  z.strictObject({
    tool: write,
    commandText: z.string().trim().min(1).max(1000),
  }),
  z.strictObject({ tool: z.literal("record_entry"), params: EntryParams }),
  z.strictObject({
    tool: z.literal("create_promise"),
    params: CreatePromise.strict(),
  }),
  z.strictObject({
    tool: z.literal("create_party"),
    params: CreateCustomer.strict(),
  }),
  z.strictObject({
    tool: z.literal("update_cash"),
    params: UpdateCash.strict(),
  }),
  z.strictObject({
    tool: z.literal("draft_reminder"),
    params: LogReminder.extend({
      channel: z.literal("copy").default("copy"),
    }).strict(),
  }),
  z.strictObject({
    tool: z.literal("void_entry"),
    params: z.strictObject({
      entryId: z.uuid(),
      reason: z.string().min(1).max(200),
    }),
  }),
]);
export const extraSchemas = {
  ...readSchemas,
  run_skill: z.strictObject({
    name: z.enum(codeNames),
    args: SkillArgs.default({}),
  }),
  load_skill: z.strictObject({ name: z.enum(promptNames) }),
  momo_products: momoSchema,
  ask_user: z.strictObject({
    question: z.string().trim().min(1).max(200),
    options: z.array(z.string().trim().min(1).max(60)).min(2).max(4),
  }),
  propose_plan: z.strictObject({
    title: z.string().trim().min(1).max(100),
    items: z.array(PlanItem).min(1).max(10),
  }),
};
export const extraDescriptions = {
  momo_products: MOMO_DESCRIPTION,
  search_entries:
    "Tra giao dịch có bộ lọc ngày/tên/loại/số tiền; tối đa 30, không tự suy ra số dư toàn sổ từ danh sách này.",
  get_profit: "Doanh thu/giá vốn/lời đúng kỳ, nói rõ nếu chỉ có tổng tháng.",
  get_aging: "Phân bổ phần chưa thanh toán FIFO theo 4 nhóm tuổi.",
  rank_parties:
    "Danh sách AI CÒN chưa thanh toán (khách, role customer) hoặc mình còn phải trả ai (nhà cung cấp, role supplier) và bao nhiêu, xếp theo số dư, trễ hạn, rủi ro hoặc lỡ hẹn (vd 'những ai còn nợ tôi và bao nhiêu', 'khách nào chưa thu nhiều nhất').",
  compare_periods: "So sánh kỳ này với kỳ trước, code tính chênh lệch.",
  cashflow_forecast:
    "Dự báo tiền theo ngày từ hẹn thu và hạn trả, dự thu có điều kiện.",
  run_skill:
    "Chạy kỹ năng code. collect_priority: hôm nay/ngày mai nên làm gì, nên thu ai trước; supplier_payment_plan: lập kế hoạch trả nhà cung cấp theo tiền đang có; end_of_day_close: chốt sổ cuối ngày. Mọi tiền/thứ tự do code tính.",
  load_skill: `Đọc hướng dẫn kỹ năng rồi dùng các tool được cho phép: ${JSON.stringify(promptSkills)}`,
  ask_user:
    "Hỏi lại người dùng khi chưa chắc: tên khớp nhiều người, chưa rõ khách hay nhà cung cấp, chưa rõ ai còn phải trả ai, thiếu số tiền. Đưa 2–4 lựa chọn ngắn; mỗi lựa chọn là câu người dùng có thể gửi lại nguyên văn (vd 'Ghi Chị Nhi mua chịu 200.000đ'). Không đoán khi còn mơ hồ.",
  propose_plan:
    "CHỈ khi người dùng yêu cầu từ 2 thao tác trở lên: đề xuất tối đa 10 thao tác, không ghi sổ. Một giao dịch đơn (kể cả khách mới) thì dùng record_entry. params phải theo schema tool ghi, hoặc commandText nguyên văn người dùng.",
};
export async function executeExtra(
  tool: keyof typeof extraSchemas,
  raw: unknown,
  req: AgentRequest,
  ctx: ShopContext,
  ledger: AgentContext,
  single: (
    name: AgentToolName,
    args: unknown,
    req: AgentRequest,
    ctx: ShopContext,
    ledger: AgentContext,
  ) => Promise<AgentResponse>,
): Promise<AgentResponse> {
  if (tool in readSchemas)
    return readTool(tool as keyof typeof readSchemas, raw, ledger);
  if (tool === "momo_products")
    return momoProducts(raw, ledger, req.messages.at(-1)?.text ?? "");
  if (tool === "ask_user") {
    const { question, options } = extraSchemas.ask_user.parse(raw);
    const r = agentReply(question, tool);
    r.cards.push({ type: "choices", question, options });
    return r;
  }
  if (tool === "load_skill") {
    const { name } = extraSchemas.load_skill.parse(raw);
    loadSkill(name);
    return agentReply("Mình sẽ đối chiếu bằng dữ liệu trong sổ.", tool);
  }
  if (tool === "run_skill") {
    const { name, args } = extraSchemas.run_skill.parse(raw);
    // Models fill optional money slots with 0 meaning "not given"; treat them as absent.
    if (args.reserve === 0) delete args.reserve;
    if (args.countedCash === 0) delete args.countedCash;
    const text = req.messages.at(-1)!.text;
    const asksForDate = /ngày nào|bao nhiêu/.test(
      req.messages.at(-2)?.text ?? "",
    );
    const previous = asksForDate
      ? req.messages
          .slice(0, -1)
          .filter((m) => m.role === "user")
          .reverse()
          .map((m) => round14Intent(m.text))
          .find((r) => r && "name" in r)
      : null;
    const requested = round14Intent(text) ?? previous;
    // Ranking who to collect from only reads the ledger, so the model may choose it for free
    // phrasing ("ngày mai nên làm gì"); skills that prepare changes still need the request.
    const readOnly = name === "collect_priority" && !args.createPromises;
    if (readOnly) delete args.dueDate;
    if (
      !readOnly &&
      (!requested || !("name" in requested) || requested.name !== name)
    )
      throw new Error(
        "Bạn cần yêu cầu đúng kỹ năng trước khi chuẩn bị kế hoạch.",
      );
    const numbers = statedNumbers(text).flatMap((n) =>
      n.kind !== "date" ? [n.value] : [],
    );
    if (
      [args.reserve, args.countedCash].some(
        (n) => n !== undefined && !numbers.includes(n),
      )
    )
      throw new Error("Số tiền cần có trong lời của bạn.");
    if (
      args.createPromises &&
      !/hen/.test(
        normalizeVi(
          asksForDate
            ? req.messages
                .filter((m) => m.role === "user")
                .slice(-2)
                .map((m) => m.text)
                .join(" ")
            : text,
        ),
      )
    )
      throw new Error("Bạn cần yêu cầu lập lời hẹn trước.");
    if (
      args.dueDate &&
      agentDate(text, calendarToday(new Date(ledger.now))) !== args.dueDate
    )
      throw new Error("Bạn cho biết ngày hẹn cụ thể nhé.");
    return runCodeSkill(name, args, {
      ...ledger,
      viewer: ctx.role === "viewer",
    });
  }
  if (ctx.role === "viewer")
    return agentReply(
      "Bạn chỉ có quyền xem sổ, nhờ chủ cửa hàng xác nhận thay đổi nhé.",
      tool,
    );
  const a = extraSchemas.propose_plan.parse(raw),
    text = req.messages.at(-1)!.text;
  if (!/ke hoach|dong y|huy|ghi|hen|nhac|cap nhat|tra/.test(normalizeVi(text)))
    throw new Error("Bạn xác nhận muốn chuẩn bị thay đổi nào nhé.");
  const items: ProposedAction[] = [];
  for (const item of a.items) {
    if ("commandText" in item) {
      if (!normalizeVi(text).includes(normalizeVi(item.commandText)))
        throw new Error("Lệnh phải có trong lời của bạn.");
      const r = await single(
        item.tool,
        {},
        { ...req, messages: [{ role: "user", text: item.commandText }] },
        ctx,
        ledger,
      );
      if (r.actions.length !== 1)
        throw new Error("Chưa đủ thông tin cho một mục của kế hoạch.");
      items.push(r.actions[0]);
      continue;
    }
    const p = item.params!;
    let proposal: ProposedAction;
    if (item.tool === "record_entry") {
      const e = EntryParams.parse(p);
      if (e.dueDate && !["credit", "purchase"].includes(e.kind))
        throw new Error("Khoản thanh toán không có ngày hẹn.");
      const party = ledger.parties.find((x) => x.id === e.partyId);
      if (!party) throw new Error("Không tìm thấy đối tác trong sổ.");
      if (
        (party.role === "supplier") !==
        ["purchase", "payout"].includes(e.kind)
      )
        throw new Error("Sai loại đối tác.");
      const named = normalizeVi(text).includes(normalizeVi(party.name));
      if (!named || parseAmountVi(text) !== e.amount)
        throw new Error(
          "Tên và số tiền phải có trong yêu cầu; kế hoạch tự phân bổ dùng run_skill.",
        );
      proposal = action(ledger, {
        kind: "entry",
        title: `Ghi ${party.name} ${formatVnd(e.amount)}`,
        entry: { ...e, role: party.role, partyName: party.name },
      });
    } else if (item.tool === "void_entry") {
      const p0 = z
        .strictObject({ entryId: z.uuid(), reason: z.string().min(1).max(200) })
        .parse(p);
      VoidEntry.parse({ reason: p0.reason });
      const entry = ledger.entries?.find(
        (e) => e.id === p0.entryId && !e.voidedAt,
      );
      if (!entry) throw new Error("Giao dịch không thuộc sổ hoặc đã hủy.");
      if (!/huy|dong y/.test(normalizeVi(text)))
        throw new Error("Bạn cần đồng ý các dòng muốn hủy.");
      proposal = action(ledger, {
        kind: "void",
        title: "Hủy giao dịch đã chọn",
        void: {
          ...p0,
          summary: `${formatVnd(entry.amount)} · ${entry.occurredAt}`,
        },
      });
    } else if (item.tool === "create_party") {
      const party = CreateCustomer.strict().parse(p);
      if (!normalizeVi(text).includes(normalizeVi(party.name)))
        throw new Error("Tên mới cần có trong yêu cầu.");
      proposal = action(ledger, {
        kind: "party",
        title: `Thêm ${party.name}`,
        party: { ...party, phone: party.phone ?? null },
      });
    } else if (item.tool === "create_promise") {
      const p0 = CreatePromise.strict().parse(p);
      const party = ledger.parties.find(
        (x) => x.id === p0.customerId && x.role === "customer",
      );
      if (!party) throw new Error("Không tìm thấy khách.");
      if (
        !normalizeVi(text).includes(normalizeVi(party.name)) ||
        parseAmountVi(text) !== p0.amount ||
        !text.includes(p0.dueDate)
      )
        throw new Error("Lời hẹn cần đúng tên, tiền, ngày bạn yêu cầu.");
      proposal = action(ledger, {
        kind: "promise",
        title: `Hẹn ${party.name}`,
        promise: { ...p0, customerName: party.name },
      });
    } else if (item.tool === "update_cash") {
      const cash = UpdateCash.strict().parse(p);
      if (
        !/cap nhat|dem|chot so/.test(normalizeVi(text)) ||
        parseAmountVi(text) !== cash.cash ||
        cash.bank !== ledger.cash?.bank
      )
        throw new Error("Bạn cho biết tiền mặt đã đếm; tài khoản giữ nguyên.");
      proposal = action(ledger, {
        kind: "cash",
        title: "Cập nhật tiền mặt",
        cash,
      });
    } else {
      const p0 = LogReminder.strict().parse(p);
      const party = ledger.parties.find(
        (x) => x.id === p0.customerId && x.role === "customer",
      );
      if (!party || !normalizeVi(text).includes(normalizeVi(party.name)))
        throw new Error("Bạn chỉ rõ khách cần nhắc nhé.");
      if (
        !verifiedWording(p0.message, [
          { name: party.name, balance: party.balance },
        ])
      )
        throw new Error("Lời nhắc có thông tin chưa được đối chiếu.");
      proposal = action(ledger, {
        kind: "reminder",
        title: `Nhắc ${party.name}`,
        reminder: {
          customerId: party.id,
          customerName: party.name,
          tone: p0.tone,
          message: p0.message,
          balance: party.balance,
        },
      });
    }
    items.push(proposal);
  }
  const keys = items.map((a) =>
    JSON.stringify({
      kind: a.kind,
      entry: a.entry,
      promise: a.promise,
      reminder: a.reminder,
      party: a.party,
      cash: a.cash,
      void: a.void,
    }),
  );
  if (new Set(keys).size !== keys.length)
    throw new Error("Kế hoạch có mục bị lặp.");
  const r = agentReply(
    "Mình đã chuẩn bị kế hoạch, bạn kiểm tra các mục rồi xác nhận nhé.",
    tool,
  );
  r.cards = [{ type: "plan", plan: plan(ledger, "custom", a.title, items) }];
  return r;
}
