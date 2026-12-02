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
import { buildCalendar, shiftDay } from "@/lib/core/calendar";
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
  const today = todayVietnam(now);
  // Vòng 12: lời hẹn của khách (quá hẹn, hôm nay, 13 ngày tới) để trả lời "ai hẹn trả", "quá hẹn".
  const calendar = buildCalendar({
    customers: summaries.filter((p) => p.role === "customer"),
    promises: ps.map(toPromise),
    payableSchedule: f.report.payableSchedule,
    today,
    from: today,
    to: shiftDay(today, 13),
  });
  const promises = [...calendar.overdue, ...calendar.events]
    .filter((e) => e.kind === "collect")
    .map((e) => ({
      partyId: e.partyId,
      name: e.partyName,
      amount: e.amount,
      date: e.date,
      status: e.status,
    }));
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
    today,
    totalOutstanding: f.report.totalOutstanding,
    totalPayable: f.report.totalPayable,
    dueWithin7Days: f.report.dueWithin7Days,
    cash: f.cash,
    capital,
    profit: f.monthly,
    cashflow: f.days,
    parties,
    dueSoon: week.dueSoon,
    promises,
    weekly: {
      weekStart: week.weekStart,
      weekEnd: week.weekEnd,
      collected: week.collected,
      newCredit: week.newCredit,
      paidSuppliers: week.paidSuppliers,
    },
  });
});
