import { ConfirmIncoming } from "@/lib/contracts";
import { route, dbResult } from "@/lib/server/http";
import { idSchema, type IdContext } from "@/lib/server/store";
import { toEntry } from "@/lib/server/rows";
import { incoming } from "@/lib/server/incoming";
import { incomingContext } from "../../route";
export const POST = route(async (request: Request, context: IdContext) => {
  const f = await incomingContext();
  const id = idSchema.parse((await context.params).id);
  const { customerId } = ConfirmIncoming.parse(await request.json());
  const result = dbResult(
    await f.ctx.supabase.rpc("confirm_incoming", {
      sid: f.ctx.shop.id,
      pid: id,
      cid: customerId,
    }),
  );
  return {
    incoming: incoming(result.incoming, f.customers),
    entry: result.entry ? toEntry(result.entry) : null,
  };
});
