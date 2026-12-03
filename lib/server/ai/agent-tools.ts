import {
  executeExtra,
  extraSchemas,
  extraDescriptions,
} from "./agent-plan-tools";
import { z } from "zod";
import type {
  AgentRequest,
  AgentResponse,
  AgentToolName,
} from "@/lib/contracts";
import { EntryKind } from "@/lib/contracts";
import { calendarToday, buildCalendar, shiftDay } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import {
  agentIntent,
  agentReply,
  mockAgent,
  partiesIn,
  type AgentContext,
} from "@/lib/core/agent-mock";
import { todoWeek } from "@/lib/core/todos";
import { normalizeVi } from "@/lib/core/vi";
import { customerLedger, type ShopContext } from "../store";
import { loadDashboard } from "../dashboard";
import { loadCapital } from "../capital";
import { dbResult } from "../http";

const tools = {
  ...extraDescriptions,
  find_party:
    "Tìm đối tác theo một phần tên khi chưa rõ là ai (vd 'tìm khách tên Lan'). Muốn biết số dư/còn bao nhiêu của một người cụ thể thì dùng get_party.",
  get_party:
    "Xem số dư, phải thu/phải trả và rủi ro của MỘT đối tác cụ thể (vd 'số dư của X', 'X còn bao nhiêu').",
  list_due:
    "Danh sách khoản SẮP ĐẾN HẠN hoặc quá hạn: khách hẹn trả và tiền phải trả nhà cung cấp (vd 'hôm nay ai hẹn trả', 'tuần này cần trả bao nhiêu', 'sắp tới phải trả ai').",
  get_reports:
    "CHỈ hai con số tổng của cả sổ: tổng chưa thu và tổng cần trả. Hỏi ai còn chưa thanh toán/bao nhiêu thì dùng rank_parties; hỏi nên làm gì/thu ai trước thì dùng run_skill collect_priority.",
  get_cash: "Xem tiền mặt và tài khoản",
  get_weekly:
    "Tóm tắt những gì ĐÃ diễn ra trong tuần (đã bán chịu, đã thu, đã trả). Không dùng cho câu hỏi về khoản sắp phải trả/sắp thu.",
  get_capital:
    "Xem nguồn vốn (tự có, vay, lãi/tháng, vốn lưu động) hoặc trả lời câu hỏi CÓ ĐỦ tiền trả nhà cung cấp không. Hỏi cần trả bao nhiêu / trả ai thì dùng list_due.",
  record_entry: "Đề xuất ghi giao dịch",
  create_promise: "Đề xuất hẹn thanh toán",
  draft_reminder: "Đề xuất nhắc khách",
  create_party: "Đề xuất thêm đối tác",
  update_cash: "Đề xuất cập nhật tiền đang có",
  void_entry: "Đề xuất hủy một giao dịch",
} satisfies Record<AgentToolName, string>;
export const writeNames = new Set<AgentToolName>([
  "record_entry",
  "create_promise",
  "draft_reminder",
  "create_party",
  "update_cash",
  "void_entry",
  "propose_plan",
]);
const named = new Set<AgentToolName>([
  "find_party",
  "get_party",
  "record_entry",
  "create_promise",
  "draft_reminder",
  "create_party",
  "void_entry",
]);
export function toolSchema(tool: AgentToolName) {
  if (tool in extraSchemas)
    return extraSchemas[tool as keyof typeof extraSchemas];
  return z.strictObject({
    ...(writeNames.has(tool)
      ? { commandText: z.string().trim().min(1).max(1000).optional() }
      : {}),
    ...(named.has(tool)
      ? { partyName: z.string().trim().max(60).optional() }
      : {}),
    ...(tool === "record_entry" ? { entryKind: EntryKind.optional() } : {}),
  });
}
export function agentTools(viewer: boolean) {
  return (Object.entries(tools) as [AgentToolName, string][])
    .filter(([name]) => !viewer || !writeNames.has(name))
    .map(([name, description]) => ({
      type: "function" as const,
      function: {
        name,
        description,
        parameters: z.toJSONSchema(toolSchema(name)),
      },
    }));
}
export function isAgentTool(name: string): name is AgentToolName {
  return Object.hasOwn(tools, name);
}
export async function loadAgentLedger(ctx: ShopContext, now: Date) {
  const dashboard = await loadDashboard(ctx);
  const [snapshot, capital] = await Promise.all([
    ctx.supabase
      .from("cash_snapshots")
      .select("cash,bank")
      .eq("shop_id", ctx.shop.id)
      .maybeSingle(),
    loadCapital(ctx, dashboard.reports, now),
  ]);
  const cash = dbResult(snapshot);
  const today = calendarToday(now);
  const calendar = buildCalendar({
    customers: dashboard.customers,
    promises: dashboard.promises,
    payableSchedule: dashboard.reports.payableSchedule,
    today,
    from: today,
    to: shiftDay(today, 30),
  });
  return {
    entries: dashboard.entries,
    promises: dashboard.promises,
    figures:
      dbResult(
        await ctx.supabase
          .from("monthly_figures")
          .select("month,revenue,cogs,expenses")
          .eq("shop_id", ctx.shop.id),
      ) ?? [],
    parties: dashboard.customers,
    events: [...calendar.overdue, ...calendar.events],
    weekly: todoWeek(dashboard.entries, today),
    cash: { cash: Number(cash?.cash ?? 0), bank: Number(cash?.bank ?? 0) },
    capital,
    now: now.toISOString(),
    viewer: ctx.role === "viewer",
  } satisfies AgentContext;
}
async function executeSingle(
  tool: AgentToolName,
  args: unknown,
  req: AgentRequest,
  ctx: ShopContext,
  ledger: AgentContext,
  boundPartyId?: string,
): Promise<AgentResponse> {
  const { partyName: requestedName, entryKind, commandText } = z
    .object({
      commandText: z.string().optional(),
      partyName: z.string().optional(),
      entryKind: EntryKind.optional(),
    })
    .parse(toolSchema(tool).parse(args));
  // Internal binding only: callers cannot send this id via toolSchema/AgentRequest.
  // Ledger rows have already been scoped to the caller's shop.
  const bound = ["get_party", "record_entry", "create_promise", "draft_reminder", "void_entry"].includes(tool)
    ? ledger.parties.find(p => p.id === boundPartyId) : undefined;
  const partyName = requestedName ?? bound?.name;
  if (writeNames.has(tool) && ctx.role === "viewer")
    return agentReply(
      "Bạn có quyền xem sổ. Vui lòng nhờ chủ cửa hàng ghi giao dịch.",
      tool,
    );
  const last = req.messages.at(-1)!.text;
  const intent = agentIntent(last);
  if (
    intent &&
    writeNames.has(intent) &&
    writeNames.has(tool) &&
    tool !== intent
  )
    return agentReply("Mình sẽ đề xuất đúng thao tác bạn vừa yêu cầu.", tool);
  // Only the person's own words are acted on: a model-quoted command is used when it
  // matches the last message after normalising case/accents/punctuation, else the message itself.
  const text =
    commandText &&
    /\b(?:va|roi)\b\s+(?:ghi|nhac|nhap|tra|them|nhan|hen)\b/.test(
      normalizeVi(last),
    ) &&
    normalizeVi(last).includes(normalizeVi(commandText))
      ? commandText
      : last;
  const single: AgentRequest = { ...req, messages: [{ role: "user", text }] };
  if (partyName && partyName !== bound?.name && !normalizeVi(text).includes(normalizeVi(partyName)))
    return agentReply("Bạn nói rõ tên đối tác giúp mình nhé.", tool);
  if (tool === "void_entry") {
    const id = text.match(/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i)?.[0];
    let row;
    if (id)
      row = dbResult(
        await ctx.supabase
          .from("entries")
          .select("id,amount,customer_id,voided_at,occurred_at")
          .eq("shop_id", ctx.shop.id)
          .eq("id", id)
          .maybeSingle(),
      );
    else if (/gan nhat|moi nhat/.test(normalizeVi(text))) {
      // Vòng 12: only a party actually named in the sentence ("giao dịch" must not fuzzy-match
      // "Anh Tuấn giao hàng").
      const matches = partiesIn(text, ledger.parties);
      if (matches.length === 1) {
        const e = (await customerLedger(ctx, matches[0].id)).entries.find(
          (e) => !e.voidedAt,
        );
        if (e)
          row = {
            id: e.id,
            amount: e.amount,
            customer_id: e.customerId,
            occurred_at: e.occurredAt,
            voided_at: null,
          };
      }
    }
    if (!row || row.voided_at)
      return agentReply(
        "Bạn cho biết mã giao dịch, hoặc tên đối tác và giao dịch gần nhất cần hủy.",
        tool,
      );
    const party = ledger.parties.find((p) => p.id === row.customer_id);
    const summary =
      (party?.name ?? "Đối tác") +
      " · " +
      formatVnd(row.amount) +
      " · " +
      calendarToday(new Date(row.occurred_at));
    const r = agentReply(
      "Bạn kiểm tra giao dịch cần hủy rồi xác nhận nhé.",
      tool,
    );
    r.actions.push({
      id: "draft",
      kind: "void",
      title: "Hủy giao dịch",
      lines: [{ label: "Giao dịch", value: summary }],
      warnings: [],
      candidates: [],
      expiresAt: new Date(Date.parse(ledger.now) + 900000).toISOString(),
      void: {
        entryId: row.id,
        reason: "Hủy theo xác nhận của người dùng",
        summary,
      },
    });
    return r;
  }
  return mockAgent(single, ledger, {
    tool,
    // Safe for writes too: partyName was checked above to appear verbatim in the person's words.
    partyName,
    entryKind,
  });
}

export async function executeAgentTool(
  tool: AgentToolName,
  args: unknown,
  req: AgentRequest,
  ctx: ShopContext,
  ledger: AgentContext,
  boundPartyId?: string,
): Promise<AgentResponse> {
  if (tool in extraSchemas)
    return executeExtra(
      tool as keyof typeof extraSchemas,
      args,
      req,
      ctx,
      ledger,
      executeSingle,
    );
  return executeSingle(tool, args, req, ctx, ledger, boundPartyId);
}
