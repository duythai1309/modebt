import { createHash } from "node:crypto";
import { calendarToday } from "@/lib/core/calendar";
import { buildTodoPlan } from "@/lib/core/todos";
import type { TodoResponse } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { getAi } from "@/lib/server/ai/client";
import { rewriteTodos } from "@/lib/server/ai/todos";
import { loadTodoInput } from "@/lib/server/todo-input";
import { createRateLimit } from "@/lib/server/rate-limit";
// Each call spends the OpenAI key; anonymous accounts are free to create.
const limit = createRateLimit(120, 3600000);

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
  limit(ctx.userId);
  const today = calendarToday();
  const input = await loadTodoInput(ctx, today);
  // ?web=1: trang web không còn tính năng nhắc khách → không sinh việc "Nhắc X".
  // App iPhone gọi không có tham số nên giữ nguyên như cũ.
  const web = new URL(request.url).searchParams.get("web") === "1";
  const options = { remind: !web };
  const slot = ctx.shop.id + (web ? ":web" : "");
  const now = Date.now();
  for (const [id, entry] of cache) if (entry.expires <= now) cache.delete(id);
  const key =
    today +
    ":" +
    createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const previous = cache.get(slot);
  const entry: CacheEntry =
    previous?.key === key
      ? previous
      : {
          key,
          result: {
            ...buildTodoPlan(input, today, options),
            usedAi: false,
            generatedAt: new Date(now).toISOString(),
          },
          lastAi: previous?.lastAi ?? -Infinity,
          pending: false,
          expires: now + 86400000,
        };
  cache.set(slot, entry);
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
            ...buildTodoPlan(input, today, options),
            usedAi: false,
            generatedAt: new Date(now).toISOString(),
          }
        : result;
      entry.pending = true;
      entry.lastAi = now;
      // Detached from Next's request lifecycle. Readers only see completed values.
      setImmediate(() => {
        void rewriteTodos(rules, ai)
          .then((rewritten) => {
            if (
              rewritten.usedAi &&
              cache.get(slot) === entry &&
              !(web && mentionsRemind(rewritten))
            )
              entry.result = {
                ...rewritten,
                generatedAt: new Date().toISOString(),
              };
          })
          .catch(() => {
            /* Keep the last usable result on model failure. */
          })
          .finally(() => {
            entry.pending = false;
          });
      });
    }
  }
  return result;
});

/** Bản AI viết lại cho web mà vẫn nói "nhắc" thì giữ bản rule-based. */
function mentionsRemind(r: TodoResponse) {
  const re = /(?<!\p{L})nhắc(?!\p{L})/iu;
  return re.test(r.summary) || r.items.some((t) => re.test(t.title));
}
