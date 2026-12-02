import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { idSchema, type IdContext } from "@/lib/server/store";
import { plansFor } from "@/lib/server/ai/agent-plans";
export const POST = route(async (_request: Request, { params }: IdContext) => {
  const ctx = await requireShop();
  return plansFor(ctx).undo(idSchema.parse((await params).id));
});
