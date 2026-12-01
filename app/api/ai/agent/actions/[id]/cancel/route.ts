import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { idSchema, type IdContext } from "@/lib/server/store";
import { cancelAction } from "@/lib/server/ai/agent-actions";
export const POST = route(async (request: Request, { params }: IdContext) => {
  const ctx = await requireShop();
  return cancelAction(ctx, idSchema.parse((await params).id));
});
