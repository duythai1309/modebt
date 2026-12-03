import { z } from "zod";
import type {
  AgentHistory,
  HistoryTurn,
  AgentResponse,
  ProposedAction,
} from "@/lib/contracts";
import type { ShopContext } from "../store";
import { dbResult, HttpError } from "../http";
import { actionOutcome } from "./agent-actions";
const Id = z.string().regex(/^[A-Za-z0-9:_-]{1,120}$/);
const ResponseSchema = z.custom<AgentResponse>((raw) => {
  const v = raw as AgentResponse | null;
  return (
    !!v &&
    typeof v === "object" &&
    typeof v.reply === "string" &&
    v.reply.length <= 10000 &&
    Array.isArray(v.actions) &&
    v.actions.length <= 3 &&
    Array.isArray(v.cards) &&
    v.cards.length <= 30 &&
    v.actions.every(
      (a: ProposedAction) => a && typeof a.id === "string" && !a.draft,
    ) &&
    v.cards.every(
      (c: {
        type?: string;
        doc?: { pending?: unknown[] };
        plan?: { items?: ProposedAction[] };
      }) =>
        c &&
        typeof c.type === "string" &&
        !c.doc?.pending?.length &&
        !c.plan?.items?.some((a) => a.draft),
    )
  );
});
export const HistoryAppend = z.strictObject({
  scope: z
    .object({
      shopId: z.string().min(1).max(120),
      userId: z.string().min(1).max(120),
    })
    .optional(),
  turns: z
    .array(
      z.discriminatedUnion("role", [
        z.strictObject({
          id: Id,
          conversationId: Id.optional(),
          createdAt: z.iso.datetime({ offset: true }).optional(),
          role: z.literal("user"),
          text: z.string().trim().min(1).max(1000),
          source: z.enum(["text", "voice", "image"]),
        }),
        z.strictObject({
          id: Id,
          conversationId: Id.optional(),
          createdAt: z.iso.datetime({ offset: true }).optional(),
          role: z.literal("assistant"),
          response: ResponseSchema,
        }),
      ]),
    )
    .min(1)
    .max(50),
});
const flatten = (turns: HistoryTurn[]) =>
  turns.flatMap((t) =>
    t.role === "assistant"
      ? [
          ...t.response.actions,
          ...t.response.cards.flatMap((c) =>
            c.type === "plan" ? c.plan.items : [],
          ),
        ]
      : [],
  );
async function storedActions(ctx: ShopContext, ids: string[]) {
  const valid = [...new Set(ids)].filter(
    (id) => z.uuid().safeParse(id).success,
  );
  if (!valid.length) return [];
  return (
    dbResult(
      await ctx.supabase
        .from("agent_actions")
        .select("id,proposal,result,expires_at,cancelled_at")
        .eq("shop_id", ctx.shop.id)
        .eq("user_id", ctx.userId)
        .in("id", valid),
    ) ?? []
  );
}
export async function appendHistory(ctx: ShopContext, raw: unknown) {
  const { turns, scope } = HistoryAppend.parse(raw);
  if (scope && (scope.shopId !== ctx.shop.id || scope.userId !== ctx.userId))
    throw new HttpError(
      409,
      "Phiên đăng nhập đã đổi. Bạn tải lại sổ trước khi đồng bộ nhé.",
    );
  if (turns.some((t) => t.id.startsWith("reset-") && (t.role !== "assistant" || t.response.reply || t.response.actions.length || t.response.cards.length)))
    throw new HttpError(400, "Mốc cuộc trò chuyện chưa hợp lệ.");
  const rows = await storedActions(
    ctx,
    flatten(turns).map((a) => a.id),
  );
  const byId = new Map(rows.map((r) => [r.id, r.proposal as ProposedAction]));
  const canonical = (a: ProposedAction) => byId.get(a.id);
  const clean: HistoryTurn[] = turns.map((t) =>
    t.role === "user"
      ? t
      : {
          ...t,
          response: {
            ...t.response,
            suggestions: [],
            actions: t.response.actions.flatMap((a) =>
              canonical(a) ? [canonical(a)!] : [],
            ),
            cards: t.response.cards.map((c) =>
              c.type === "plan"
                ? {
                    ...c,
                    plan: {
                      ...c.plan,
                      items: c.plan.items.flatMap((a) =>
                        canonical(a)
                          ? [{ ...canonical(a)!, checked: a.checked }]
                          : [],
                      ),
                    },
                  }
                : c,
            ),
          },
        },
  );
  dbResult(
    await ctx.supabase.from("agent_turns").upsert(
      clean.map((turn) => ({
        id: turn.id,
        shop_id: ctx.shop.id,
        user_id: ctx.userId,
        turn,
      })),
      { onConflict: "shop_id,user_id,id", ignoreDuplicates: true },
    ),
  );
  const saved = dbResult(await ctx.supabase.from("agent_turns")
    .select("id,turn,created_at").eq("shop_id", ctx.shop.id).eq("user_id", ctx.userId)
    .in("id", turns.map((t) => t.id))) ?? [];
  return { ok: true as const, turns: saved.map((r) => ({ ...r.turn, id: r.id, createdAt: r.created_at })) };
}
export async function readHistory(
  ctx: ShopContext,
  url: URL,
): Promise<AgentHistory> {
  const expectedShop = url.searchParams.get("shopId"),
    expectedUser = url.searchParams.get("userId");
  if (
    (expectedShop && expectedShop !== ctx.shop.id) ||
    (expectedUser && expectedUser !== ctx.userId)
  )
    throw new HttpError(409, "Phiên đăng nhập đã đổi. Bạn tải lại sổ nhé.");
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .parse(url.searchParams.get("limit") ?? 50);
  const requested = z
    .array(z.uuid())
    .max(100)
    .parse(
      (url.searchParams.get("actionIds") ?? "").split(",").filter(Boolean),
    );
  // The reset is independent of the current page, even after >50 turns in a conversation.
  const resetRows = dbResult(await ctx.supabase.from("agent_turns")
    .select("id,created_at").eq("shop_id", ctx.shop.id).eq("user_id", ctx.userId)
    .like("id", "reset-%").order("created_at", { ascending: false })
    .order("id", { ascending: false }).limit(1)) ?? [];
  let query = ctx.supabase
    .from("agent_turns")
    .select("id,turn,created_at")
    .eq("shop_id", ctx.shop.id)
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (resetRows[0]) query = query.gte("created_at", resetRows[0].created_at);
  const before = url.searchParams.get("before");
  if (before) {
    let cursor;
    try {
      cursor = z
        .object({ at: z.iso.datetime({ offset: true }), id: Id })
        .parse(JSON.parse(Buffer.from(before, "base64url").toString()));
    } catch {
      throw new HttpError(400, "Mốc lịch sử không hợp lệ.");
    }
    query = query.or(
      `created_at.lt.${cursor.at},and(created_at.eq.${cursor.at},id.lt.${cursor.id})`,
    );
  }
  const rows = dbResult(await query) ?? [],
    page = rows.slice(0, limit);
  const turns: HistoryTurn[] = page
    .map((r) => ({
      ...r.turn,
      id: r.id,
      createdAt: r.created_at,
    }))
    .reverse()
    .filter((t) => !t.id.startsWith("reset-") && (t.role === "user" || !!t.response.reply?.trim()) &&
      (!resetRows[0] || t.conversationId === resetRows[0].id || (!t.conversationId && t.createdAt! > resetRows[0].created_at)));
  const ids = [...new Set([...flatten(turns).map((a) => a.id), ...requested])];
  const saved = await storedActions(ctx, ids);
  const canonical = new Map(
    saved.map((r) => [r.id, r.proposal as ProposedAction]),
  );
  for (const t of turns)
    if (t.role === "assistant") {
      t.response = {
        ...t.response,
        actions: t.response.actions.map((a) => canonical.get(a.id) ?? a),
        cards: t.response.cards.map((c) =>
          c.type === "plan"
            ? {
                ...c,
                plan: {
                  ...c.plan,
                  items: c.plan.items.map((a) => ({
                    ...a,
                    ...canonical.get(a.id),
                  })),
                },
              }
            : c,
        ),
      };
    }
  const actions: AgentHistory["actions"] = Object.fromEntries(
    ids.map((id) => [id, { status: "unavailable" }]),
  );
  const entryIds = saved.flatMap((r) =>
    r.result?.entry && r.proposal.kind === "entry"
      ? [r.result.entry.id]
      : (r.result?.import?.entryIds ?? []),
  );
  const voided = new Set(
    entryIds.length
      ? (
          dbResult(
            await ctx.supabase
              .from("entries")
              .select("id")
              .eq("shop_id", ctx.shop.id)
              .in("id", entryIds)
              .not("voided_at", "is", null),
          ) ?? []
        ).map((r) => r.id)
      : [],
  );
  for (const row of saved) {
    const p = row.proposal as ProposedAction;
    if (row.result) {
      const result = actionOutcome(p, row.result);
      const all = result.undo
        ? [result.undo.entryId]
        : (result.import?.entryIds ?? []);
      actions[row.id] = {
        status:
          all.length && all.every((id) => voided.has(id))
            ? "cancelled"
            : "done",
        result,
      };
    } else
      actions[row.id] = {
        status: row.cancelled_at
          ? "cancelled"
          : Date.parse(row.expires_at) <= Date.now()
            ? "expired"
            : "pending",
      };
  }
  return {
    turns,
    actions,
    ...(resetRows[0] ? { reset: { id: resetRows[0].id, createdAt: resetRows[0].created_at } } : {}),
    nextCursor:
      rows.length > limit
        ? Buffer.from(
            JSON.stringify({
              at: page.at(-1)!.created_at,
              id: page.at(-1)!.id,
            }),
          ).toString("base64url")
        : null,
  };
}
