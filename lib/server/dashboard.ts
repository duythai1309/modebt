import { requireShop } from "@/lib/server/auth";
import { calendarReportTotals, calendarToday } from "@/lib/core/calendar";
import { aging, dueSchedule } from "@/lib/core/ledger";
import { toCustomer, toEntry, toPromise } from "@/lib/server/rows";
import { rowsFor } from "@/lib/server/store";
import {
  buildSummaries,
  sortSummaries,
  effectivePromises,
} from "@/lib/server/summaries";
export async function loadDashboard(
  ctx: Awaited<ReturnType<typeof requireShop>>,
) {
  const [cs, es, ps] = await Promise.all([
    rowsFor(ctx.supabase, "customers", ctx.shop.id),
    rowsFor(
      ctx.supabase,
      "entries",
      ctx.shop.id,
      undefined,
      "id,customer_id,kind,due_date,amount,occurred_at,source,voided_at,items,note,void_reason,replaces_entry_id",
    ),
    rowsFor(ctx.supabase, "promises", ctx.shop.id),
  ]);
  const now = new Date();
  const entries = es.map(toEntry);
  const summaries = buildSummaries(
    cs.map(toCustomer),
    entries,
    effectivePromises(ps.map(toPromise), now),
    now,
  );
  const suppliers = summaries.filter((c) => c.role === "supplier");
  const customers = summaries.filter((c) => c.role !== "supplier");
  const payableSchedule = suppliers
    .flatMap((c) =>
      dueSchedule(
        entries.filter((e) => e.customerId === c.id),
        now,
      ).map((d) => ({ ...d, supplierId: c.id, supplierName: c.name })),
    )
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        a.supplierId.localeCompare(b.supplierId),
    );
  const until = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(now.getTime() + 7 * 86400000));
  const buckets = customers.reduce(
    (sum, c) => {
      const a = aging(
        entries.filter((e) => e.customerId === c.id),
        now,
      );
      return {
        d0_7: sum.d0_7 + a.d0_7,
        d8_30: sum.d8_30 + a.d8_30,
        d31plus: sum.d31plus + a.d31plus,
      };
    },
    { d0_7: 0, d8_30: 0, d31plus: 0 },
  );
  const promises = ps.map(toPromise);
  const reports = {
    ...calendarReportTotals({
      promises,
      customers: summaries,
      payableSchedule,
      today: calendarToday(now),
    }),
    totalOutstanding: customers.reduce((n, c) => n + Math.max(0, c.balance), 0),
    aging: buckets,
    totalPayable: suppliers.reduce((n, c) => n + Math.max(0, c.balance), 0),
    dueWithin7Days: payableSchedule
      .filter((d) => d.dueDate <= until)
      .reduce((n, d) => n + d.amount, 0),
    payableSchedule,
    collectFirst: sortSummaries(
      customers.filter((c) => c.balance > 0),
      "risk",
    ).slice(0, 5),
  };
  return { reports, customers: summaries, promises, entries };
}
