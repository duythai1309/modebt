import { ImportRequest } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route, dbResult } from "@/lib/server/http";
import { validateEntryRole } from "@/lib/server/store";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const { lines } = ImportRequest.parse(await request.json());
  for (const line of lines) validateEntryRole(line.role, line);
  return dbResult(
    await ctx.supabase.rpc("import_lines", { sid: ctx.shop.id, lines }),
  );
});
