import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { loadDashboard } from "@/lib/server/dashboard";
import {
  buildCalendar,
  calendarToday,
  validateCalendarRange,
} from "@/lib/core/calendar";
export const GET = route(async (request: Request) => {
  const ctx = await requireShop();
  const query = new URL(request.url).searchParams;
  const range = validateCalendarRange(query.get("from"), query.get("to"));
  const data = await loadDashboard(ctx);
  return buildCalendar({
    ...range,
    today: calendarToday(),
    customers: data.customers,
    promises: data.promises,
    payableSchedule: data.reports.payableSchedule,
  });
});
