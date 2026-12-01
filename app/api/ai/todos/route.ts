import { after } from "next/server";
import { createHash } from "node:crypto";
import { calendarToday } from "@/lib/core/calendar";
import { buildTodoPlan } from "@/lib/core/todos";
import type { TodoResponse } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { getAi } from "@/lib/server/ai/client";
import { rewriteTodos } from "@/lib/server/ai/todos";
import { loadTodoInput } from "@/lib/server/todo-input";

type CacheEntry = {
  key: string;
  result: TodoResponse;
  lastAi: number;
  pending: boolean;
  expires: number;
};
const cache = new Map<string, CacheEntry>();
const minute = 60_000;
export const GET = route(async (request: Request) => {
  const ctx = await requireShop();
  const today = calendarToday();
  const input = await loadTodoInput(ctx, today);
  const now = Date.now();
  for (const [id, entry] of cache) if (entry.expires <= now) cache.delete(id);
  const key =
    today +
    ":" +
    createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const previous = cache.get(ctx.shop.id);
  const entry: CacheEntry =
    previous?.key === key
      ? previous
      : {
          key,
          result: {
            ...buildTodoPlan(input, today),
            usedAi: false,
            generatedAt: new Date(now).toISOString(),
          },
          lastAi: previous?.lastAi ?? -Infinity,
          pending: false,
          expires: now + 86400000,
        };
  cache.set(ctx.shop.id, entry);
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  const result = entry.result;
  if (
    !entry.pending &&
    now - entry.lastAi >= minute &&
    result.items.length &&
    (!result.usedAi || refresh)
  ) {
    const ai = getAi();
    if (ai) {
      const rules = result.usedAi
        ? {
            ...buildTodoPlan(input, today),
            usedAi: false,
            generatedAt: new Date(now).toISOString(),
          }
        : result;
      entry.pending = true;
      entry.lastAi = now;
      after(async () => {
        try {
          const rewritten = await rewriteTodos(rules, ai);
          // An obsolete callback retains only its own cache entry.
          if (rewritten.usedAi)
            entry.result = {
              ...rewritten,
              generatedAt: new Date().toISOString(),
            };
        } finally {
          entry.pending = false;
        }
      });
    }
  }
  return result;
});
