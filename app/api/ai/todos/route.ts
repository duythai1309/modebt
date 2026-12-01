import { createHash } from "node:crypto";
import { calendarToday } from "@/lib/core/calendar";
import { buildTodoCandidates, todoSummary } from "@/lib/core/todos";
import type { TodoResponse } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { getAi } from "@/lib/server/ai/client";
import { rewriteTodos } from "@/lib/server/ai/todos";
import { loadTodoInput } from "@/lib/server/todo-input";

type CacheEntry = {
  key: string;
  result: Promise<TodoResponse>;
  lastAi: number;
  expires: number;
};
const cache = new Map<string, CacheEntry>();
const minute = 60_000;
export const GET = route(async (request: Request) => {
  const { searchParams } = new URL(request.url);
  const ctx = await requireShop();
  const today = calendarToday();
  const input = await loadTodoInput(ctx, today);
  const now = Date.now();
  for (const [id, entry] of cache) if (entry.expires <= now) cache.delete(id);
  const shop = ctx.shop.id;
  const key =
    today +
    ":" +
    createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const previous = cache.get(shop);
  if (previous?.key === key && searchParams.get("refresh") !== "1")
    return previous.result;
  const items = buildTodoCandidates(input, today);
  const base = {
    items,
    summary: todoSummary(items),
    generatedAt: new Date(now).toISOString(),
    usedAi: false,
  };
  const ai = items.length ? getAi() : null;
  const limited = !!ai && !!previous && now - previous.lastAi < minute;
  // A changed ledger must immediately receive fresh rules even during the AI cooldown.
  if (limited && previous.key === key) return previous.result;
  const result =
    ai && !limited ? rewriteTodos(base, ai) : Promise.resolve(base);
  const lastAi = ai && !limited ? now : (previous?.lastAi ?? 0);
  cache.set(shop, {
    key,
    result,
    lastAi,
    expires: limited ? lastAi + minute : now + 86400_000,
  });
  return result;
});
