import { ChatRequest } from "@/lib/contracts";
import { finance } from "@/lib/server/finance";
import { route, HttpError } from "@/lib/server/http";
import { answerChat } from "@/lib/server/ai/chat";
import { createRateLimit } from "@/lib/server/rate-limit";
import { rowsFor } from "@/lib/server/store";
import { toCustomer, toEntry, toPromise } from "@/lib/server/rows";
import {
  buildSummaries,
  effectivePromises,
  todayVietnam,
} from "@/lib/server/summaries";
import { GET as weekly } from "@/app/api/weekly/route";
import type { Weekly } from "@/lib/contracts";
import { loadCapital } from "@/lib/server/capital";
const limit = createRateLimit(30, 3600000);

export const POST = route(async (request: Request) => {
  const f = await finance();
  limit(f.ctx.userId);
  const { messages } = ChatRequest.parse(await request.json());
  if (messages.at(-1)?.role !== "user")
    throw new HttpError(400, "Vui lòng gửi câu hỏi cuối cùng");
  const [cs, es, ps, w, capital] = await Promise.all([
    rowsFor(f.ctx.supabase, "customers", f.ctx.shop.id),
    rowsFor(f.ctx.supabase, "entries", f.ctx.shop.id),
    rowsFor(f.ctx.supabase, "promises", f.ctx.shop.id),
    weekly(),
    loadCapital(f.ctx, f.report),
  ]);
  if (!w.ok) throw new HttpError(503, "Chưa tải được số liệu tuần");
  const week: Weekly = await w.json();
  const now = new Date();
  const summaries = buildSummaries(
    cs.map(toCustomer),
    es.map(toEntry),
    effectivePromises(ps.map(toPromise), now),
    now,
  );
  const order = new Map(f.report.collectFirst.map((p, i) => [p.id, i]));
  const parties = summaries
    .sort((a, b) => (order.get(a.id) ?? 100) - (order.get(b.id) ?? 100))
    .map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      balance: p.balance,
      reason: p.risk.explanation,
    }));
  return answerChat(messages, {
    shopName: f.ctx.shop.name,
    today: todayVietnam(now),
    totalOutstanding: f.report.totalOutstanding,
    totalPayable: f.report.totalPayable,
    dueWithin7Days: f.report.dueWithin7Days,
    cash: f.cash,
    capital,
    profit: f.monthly,
    cashflow: f.days,
    parties,
    dueSoon: week.dueSoon,
    weekly: {
      weekStart: week.weekStart,
      weekEnd: week.weekEnd,
      collected: week.collected,
      newCredit: week.newCredit,
      paidSuppliers: week.paidSuppliers,
    },
  });
});
