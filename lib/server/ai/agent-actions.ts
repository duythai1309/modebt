import { normalizeVi, stripHonorific } from "@/lib/core/vi";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import {
  ImportRequest,
  ConfirmAction,
  CreateCustomer,
  CreateEntry,
  CreatePromise,
  LogReminder,
  UpdateCash,
  VoidEntry,
  type ConfirmResult,
  type ProposedAction,
  type AgentRequest,
} from "@/lib/contracts";
import {
  cashRow,
  entryRow,
  partyRow,
  promiseRow,
  reminderRow,
} from "../ledger-write";
import { drawer } from "@/lib/core/finance";
import { formatVnd } from "@/lib/core/format";
import { dbResult, HttpError } from "../http";
import {
  customerLedger,
  statementUrl,
  validateEntryRole,
  type ShopContext,
} from "../store";
import { toEntry, toPromise, toCustomer } from "../rows";
import { finance } from "../finance";

function writer(ctx: ShopContext) {
  if (ctx.role === "viewer")
    throw new HttpError(403, "Bạn chỉ có quyền xem sổ.");
}
export async function saveActions(
  ctx: ShopContext,
  actions: ProposedAction[],
  source: AgentRequest["source"],
) {
  if (!actions.length) return [];
  writer(ctx);
  if (actions.some((a) => a.draft))
    throw new HttpError(500, "Không lưu thao tác nháp");
  const saved = actions.map((a) => ({
    ...a,
    id: randomUUID(),
    expiresAt: new Date(Date.now() + 900000).toISOString(),
  }));
  dbResult(
    await ctx.supabase.from("agent_actions").insert(
      saved.map((a) => ({
        id: a.id,
        shop_id: ctx.shop.id,
        user_id: ctx.userId,
        proposal: a,
        source,
        expires_at: a.expiresAt,
      })),
    ),
  );
  return saved;
}
type RawRow = Record<string, unknown>;
type Outcome = {
  entry?: RawRow;
  promise?: RawRow;
  party?: RawRow;
  message?: string;
  phone?: string | null;
  token?: string;
  cash?: ConfirmResult["cash"];
  import?: import("@/lib/contracts").ImportResponse;
  summary: string;
};
type Stored = {
  proposal: ProposedAction;
  source: AgentRequest["source"];
  expires_at: string;
  cancelled_at: string | null;
  result: Outcome | null;
};
function result(a: ProposedAction, o: Outcome): ConfirmResult {
  const entry = o.entry && toEntry(o.entry);
  return {
    ...(o.import && { import: o.import }),
    actionId: a.id,
    kind: a.kind,
    summary: o.summary,
    undo: a.kind === "entry" && entry ? { entryId: entry.id } : null,
    ...(entry && { entry }),
    ...(o.party && { party: toCustomer(o.party) }),
    ...(o.promise && { promise: toPromise(o.promise) }),
    ...(o.cash && { cash: o.cash }),
    ...(o.message &&
      o.token && {
        reminder: {
          message: o.message,
          phone: o.phone ?? null,
          shareUrl: statementUrl(o.token),
        },
      }),
  };
}
export async function confirmAction(
  ctx: ShopContext,
  id: string,
  raw: unknown,
): Promise<ConfirmResult> {
  writer(ctx);
  const edits = ConfirmAction.strict().parse(raw);
  const stored = dbResult(
    await ctx.supabase
      .from("agent_actions")
      .select("proposal,source,expires_at,cancelled_at,result")
      .eq("shop_id", ctx.shop.id)
      .eq("user_id", ctx.userId)
      .eq("id", id)
      .maybeSingle<Stored>(),
  );
  if (!stored) throw new HttpError(404, "Không tìm thấy thao tác.");
  const a = stored.proposal;
  // Round 15: a draft (first OCR read, still being verified) is never confirmable.
  if (a.draft)
    throw new HttpError(
      409,
      "Bản đọc nháp — đợi kiểm tra xong rồi xác nhận nhé.",
    );
  if (stored.result) return result(a, stored.result);
  if (stored.cancelled_at || Date.parse(stored.expires_at) <= Date.now())
    throw new HttpError(410, "Đề xuất đã hết hạn hoặc đã hủy.");
  const cmd: Record<string, unknown> = { kind: a.kind };
  const target =
    a.entry?.partyId ?? a.promise?.customerId ?? a.reminder?.customerId;
  const role = a.entry?.role ?? "customer";
  const name =
    a.entry?.partyName ??
    a.promise?.customerName ??
    a.reminder?.customerName ??
    "";
  let pid = edits.partyId === undefined ? target : edits.partyId;
  let balance = 0,
    partyName = name;
  if (["entry", "promise", "reminder"].includes(a.kind)) {
    if (edits.createParty) {
      if (pid || !name)
        throw new HttpError(400, "Chọn tạo mới hoặc chọn một đối tác.");
      pid = randomUUID();
      cmd.party = {
        ...partyRow(
          ctx.shop.id,
          CreateCustomer.parse({
            name,
            role,
            phone: a.party?.phone ?? null,
            note: a.entry?.note ?? null,
          }),
        ),
        id: pid,
      };
    } else {
      if (
        !pid ||
        (a.candidates.length && !a.candidates.some((c) => c.partyId === pid)) ||
        (target && pid !== target)
      )
        throw new HttpError(400, "Vui lòng chọn đúng đối tác.");
      const { customer } = await customerLedger(ctx, pid);
      if (customer.role !== role) throw new HttpError(400, "Sai loại đối tác.");
      balance = customer.balance;
      partyName = customer.name;
    }
  }
  if (a.kind === "import" && a.import) {
    const parsed = ImportRequest.parse(a.import);
    for (const line of parsed.lines) validateEntryRole(line.role, line);
    cmd.import = parsed.lines.map((line) => ({
      ...line,
      nameSearch:
        normalizeVi(stripHonorific(line.partyName)) +
        " " +
        normalizeVi(line.partyName),
    }));
    cmd.summary = "Đã nhập " + parsed.lines.length + " dòng vào sổ.";
  } else if (a.kind === "party" && a.party)
    cmd.party = partyRow(ctx.shop.id, CreateCustomer.parse(a.party));
  else if (a.kind === "entry" && a.entry) {
    const e = a.entry,
      amount = edits.amount ?? e.amount;
    const due = edits.dueDate === undefined ? e.dueDate : edits.dueDate;
    if (due) z.iso.date().parse(due);
    if (due && !["credit", "purchase"].includes(e.kind))
      throw new HttpError(400, "Loại giao dịch này không có ngày hẹn.");
    const b = CreateEntry.parse({
      customerId: pid,
      kind: e.kind,
      amount,
      note: e.note,
      dueDate: e.kind === "purchase" ? due : null,
      source: stored.source === "voice" ? "voice" : "manual",
    });
    validateEntryRole(role, b);
    cmd.entry = entryRow(ctx, b);
    if (e.kind === "credit" && due)
      cmd.promise = promiseRow(
        ctx.shop.id,
        CreatePromise.parse({ customerId: pid, amount, dueDate: due }),
      );
    cmd.summary = "Đã ghi " + formatVnd(amount) + " cho " + partyName + ".";
  } else if (a.kind === "promise" && a.promise) {
    const dueDate = z.iso
      .date()
      .parse(edits.dueDate === undefined ? a.promise.dueDate : edits.dueDate);
    cmd.promise = promiseRow(
      ctx.shop.id,
      CreatePromise.parse({
        customerId: pid,
        amount: edits.amount ?? a.promise.amount,
        dueDate,
      }),
    );
  } else if (a.kind === "reminder" && a.reminder) {
    let message = edits.message ?? a.reminder.message;
    if (!edits.message && partyName !== a.reminder.customerName)
      message = message.replace(a.reminder.customerName, partyName);
    const b = LogReminder.parse({
      customerId: pid,
      tone: a.reminder.tone,
      channel: "copy",
      message,
    });
    cmd.reminder = reminderRow(ctx.shop.id, b, balance);
    cmd.token = randomBytes(24).toString("base64url");
  } else if (a.kind === "cash" && a.cash) {
    const values = UpdateCash.parse(a.cash),
      f = await finance();
    const row = cashRow(ctx.shop.id, values);
    cmd.cash = row;
    cmd.drawer = drawer(
      row.cash,
      row.bank,
      f.report.totalPayable,
      f.report.dueWithin7Days,
      f.monthly.revenue ? (f.monthly.profit ?? 0) / f.monthly.revenue : 0,
      row.updated_at,
    );
  } else if (a.kind === "void" && a.void) {
    cmd.entryId = z.uuid().parse(a.void.entryId);
    cmd.reason = VoidEntry.parse({ reason: a.void.reason }).reason;
  } else if (a.kind !== "party")
    throw new HttpError(400, "Đề xuất không hợp lệ.");
  cmd.summary ??= {
    import: "Đã nhập các dòng vào sổ.",
    party: "Đã thêm đối tác.",
    promise: "Đã lưu lời hẹn.",
    reminder: "Đã chuẩn bị lời nhắc để chia sẻ.",
    cash: "Đã cập nhật tiền đang có.",
    void: "Đã hủy giao dịch.",
    entry: "Đã ghi sổ.",
  }[a.kind];
  const o = dbResult(
    await ctx.supabase.rpc("confirm_agent_action", {
      aid: id,
      sid: ctx.shop.id,
      cmd,
    }),
  ) as Outcome;
  return result(a, o);
}
export async function cancelAction(ctx: ShopContext, id: string) {
  writer(ctx);
  const row = dbResult(
    await ctx.supabase
      .from("agent_actions")
      .update({ cancelled_at: new Date().toISOString() })
      .eq("id", id)
      .eq("shop_id", ctx.shop.id)
      .eq("user_id", ctx.userId)
      .is("used_at", null)
      .is("cancelled_at", null)
      .select("id")
      .maybeSingle(),
  );
  if (!row) throw new HttpError(404, "Thao tác không còn chờ xác nhận.");
  return { ok: true };
}
