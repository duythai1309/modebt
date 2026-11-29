import { SimulateIncoming } from "@/lib/contracts";
import { route, dbResult } from "@/lib/server/http";
import { finance } from "@/lib/server/finance";
import { incoming } from "@/lib/server/incoming";
import { buildSummaries } from "@/lib/server/summaries";
import { rowsFor } from "@/lib/server/store";
import { toCustomer, toEntry } from "@/lib/server/rows";
export async function incomingContext() {
  const f = await finance();
  const cs = (await rowsFor(f.ctx.supabase, "customers", f.ctx.shop.id)).map(
    toCustomer,
  );
  const es = (await rowsFor(f.ctx.supabase, "entries", f.ctx.shop.id)).map(
    toEntry,
  );
  return { ...f, customers: buildSummaries(cs, es, [], new Date()) };
}
export const GET = route(async (request: Request) => {
  const f = await incomingContext();
  const status = new URL(request.url).searchParams.get("status") ?? "pending";
  const rows =
    dbResult(
      await f.ctx.supabase
        .from("incoming_payments")
        .select("*")
        .eq("shop_id", f.ctx.shop.id)
        .eq("status", status),
    ) ?? [];
  return rows.map((r) => incoming(r, f.customers));
});
export const POST = route(async (request: Request) => {
  const f = await incomingContext();
  const body = SimulateIncoming.parse(await request.json());
  const row = dbResult(
    await f.ctx.supabase
      .from("incoming_payments")
      .insert({ shop_id: f.ctx.shop.id, ...body })
      .select("*")
      .single(),
  );
  return incoming(row, f.customers);
});
