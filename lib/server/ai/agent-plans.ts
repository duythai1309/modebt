import { randomUUID } from "node:crypto";
import {
  ConfirmPlan,
  type AgentPlan,
  type AgentRequest,
  type AgentResponse,
  type ConfirmAction,
  type ConfirmResult,
  type PlanResult,
  type ProposedAction,
} from "@/lib/contracts";
import type { ShopContext } from "../store";
import { dbResult, HttpError } from "../http";
import { confirmAction } from "./agent-actions";
export type PlanRecord = {
  id: string;
  proposal: ProposedAction & { plan_id: string };
  result: unknown;
};
export function planService(deps: {
  read(id: string): Promise<PlanRecord[]>;
  confirm(id: string, edits: ConfirmAction): Promise<ConfirmResult>;
  void(id: string): Promise<void>;
  writable(): void;
}) {
  const rows = async (id: string) => {
    const found = await deps.read(id);
    if (!found.length)
      throw new HttpError(404, "Không tìm thấy kế hoạch trong sổ của bạn.");
    return found;
  };
  return {
    async confirm(id: string, raw: unknown): Promise<PlanResult> {
      deps.writable();
      const input = ConfirmPlan.parse(raw),
        all = await rows(id),
        ids = new Set(all.map((r) => r.id));
      if (
        input.itemIds.some((id) => !ids.has(id)) ||
        Object.keys(input.edits ?? {}).some((id) => !input.itemIds.includes(id))
      )
        throw new HttpError(400, "Mục không thuộc kế hoạch đã chọn.");
      const results: ConfirmResult[] = [],
        failed: PlanResult["failed"] = [];
      // Sequential: a failure is isolated, and confirmed items reuse the RPC's saved outcome.
      for (const itemId of input.itemIds) {
        try {
          results.push(await deps.confirm(itemId, input.edits?.[itemId] ?? {}));
        } catch (e) {
          failed.push({
            itemId,
            error:
              e instanceof HttpError
                ? e.message
                : "Chưa xác nhận được mục này. Bạn kiểm tra rồi thử lại nhé.",
          });
        }
      }
      const saved = await rows(id),
        entryIds = new Set<string>();
      for (const row of saved.filter((r) => r.result)) {
        const result = await deps.confirm(row.id, {});
        if (result.undo) entryIds.add(result.undo.entryId);
        for (const eid of result.import?.entryIds ?? []) entryIds.add(eid);
      }
      return { results, failed, undo: { entryIds: [...entryIds] } };
    },
    async undo(id: string) {
      deps.writable();
      const all = await rows(id),
        ids = new Set<string>();
      for (const row of all.filter((r) => r.result)) {
        const r = await deps.confirm(row.id, {});
        if (r.undo) ids.add(r.undo.entryId);
        for (const eid of r.import?.entryIds ?? []) ids.add(eid);
      }
      const failed: { entryId: string; error: string }[] = [],
        entryIds: string[] = [];
      for (const eid of ids) {
        try {
          await deps.void(eid);
          entryIds.push(eid);
        } catch {
          failed.push({
            entryId: eid,
            error: "Chưa hoàn tác được, bạn thử lại nhé.",
          });
        }
      }
      return { entryIds, failed };
    },
  };
}
export function plansFor(ctx: ShopContext) {
  return planService({
    writable: () => {
      if (ctx.role === "viewer")
        throw new HttpError(403, "Bạn chỉ có quyền xem sổ.");
    },
    read: async (id) =>
      dbResult(
        await ctx.supabase
          .from("agent_actions")
          .select("id,proposal,result")
          .eq("shop_id", ctx.shop.id)
          .eq("user_id", ctx.userId)
          .eq("proposal->>plan_id", id),
      ) as PlanRecord[],
    confirm: (id, edits) => confirmAction(ctx, id, edits),
    void: async (id) => {
      const get = async () =>
        dbResult(
          await ctx.supabase
            .from("entries")
            .select("id,voided_at")
            .eq("shop_id", ctx.shop.id)
            .eq("id", id)
            .maybeSingle(),
        );
      const row = await get();
      if (!row) throw new HttpError(404, "Không tìm thấy giao dịch.");
      if (row.voided_at) return;
      const r = await ctx.supabase.rpc("void_entry", {
        entry_id: id,
        reason: "Hoàn tác kế hoạch đã xác nhận",
        replacement: null,
      });
      if (r.error && !(await get())?.voided_at) dbResult(r);
    },
  });
}
export async function savePlans(
  ctx: ShopContext,
  response: AgentResponse,
  source: AgentRequest["source"],
) {
  const cards: AgentResponse["cards"] = [];
  for (const card of response.cards) {
    if (card.type !== "plan") {
      cards.push(card);
      continue;
    }
    if (ctx.role === "viewer") {
      cards.push({ ...card, plan: { ...card.plan, items: [] } });
      continue;
    }
    const id = randomUUID(),
      expiresAt = new Date(Date.now() + 900000).toISOString();
    const plan: AgentPlan = {
      ...card.plan,
      id,
      expiresAt,
      items: card.plan.items.map((a) => ({
        ...a,
        id: randomUUID(),
        expiresAt,
      })),
    };
    if (plan.items.length)
      dbResult(
        await ctx.supabase
          .from("agent_actions")
          .insert(
            plan.items.map((a) => ({
              id: a.id,
              shop_id: ctx.shop.id,
              user_id: ctx.userId,
              source,
              expires_at: expiresAt,
              proposal: {
                ...a,
                plan_id: id,
                plan_title: plan.title,
                plan_skill: plan.skill,
              },
            })),
          ),
      );
    cards.push({ type: "plan", plan });
  }
  return cards;
}
