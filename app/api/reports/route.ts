import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { aging } from "@/lib/core/ledger";
import { toCustomer, toEntry, toPromise } from "@/lib/server/rows";
import { rowsFor } from "@/lib/server/store";
import {
  buildSummaries,
  sortSummaries,
  effectivePromises,
} from "@/lib/server/summaries";
export const GET = route(async () => {
  const ctx = await requireShop();
  const [cs, es, ps] = await Promise.all([
    rowsFor(ctx.supabase, "customers", ctx.shop.id),
    rowsFor(ctx.supabase, "entries", ctx.shop.id),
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
  const buckets = summaries.reduce(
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
  return {
    totalOutstanding: summaries.reduce((n, c) => n + Math.max(0, c.balance), 0),
    aging: buckets,
    collectFirst: sortSummaries(
      summaries.filter((c) => c.balance > 0),
      "risk",
    ).slice(0, 5),
  };
});
