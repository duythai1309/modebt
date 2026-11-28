import { requireShop } from "@/lib/server/auth";
import { route, dbRow } from "@/lib/server/http";
import { z } from "zod";
import { CreateCustomer, PartyRole } from "@/lib/contracts";
import { normalizeVi, stripHonorific, matchCustomer } from "@/lib/core/vi";
import { toCustomer, toEntry, toPromise } from "@/lib/server/rows";
import { rowsFor } from "@/lib/server/store";
import {
  buildSummaries,
  sortSummaries,
  effectivePromises,
} from "@/lib/server/summaries";
export const GET = route(async (request: Request) => {
  const ctx = await requireShop();
  const params = new URL(request.url).searchParams;
  const sort = z
    .enum(["balance", "overdue", "risk", "due"])
    .parse(params.get("sort") || "balance");
  const [cs, es, ps] = await Promise.all([
    rowsFor(ctx.supabase, "customers", ctx.shop.id),
    rowsFor(ctx.supabase, "entries", ctx.shop.id),
    rowsFor(ctx.supabase, "promises", ctx.shop.id),
  ]);
  const q = (params.get("q") || "").trim().slice(0, 200);
  const role = PartyRole.parse(params.get("role") || "customer");
  const customers = cs.map(toCustomer).filter((c) => c.role === role);
  const filtered = q
    ? matchCustomer(q, customers, customers.length)
    : customers;
  const now = new Date();
  return sortSummaries(
    buildSummaries(
      filtered,
      es.map(toEntry),
      effectivePromises(ps.map(toPromise), now),
      now,
    ),
    sort,
  );
});
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const body = CreateCustomer.parse(await request.json());
  return toCustomer(
    dbRow(
      await ctx.supabase
        .from("customers")
        .insert({
          ...body,
          shop_id: ctx.shop.id,
          name_search:
            normalizeVi(stripHonorific(body.name)) +
            " " +
            normalizeVi(body.name),
        })
        .select("*")
        .single(),
    ),
  );
});
