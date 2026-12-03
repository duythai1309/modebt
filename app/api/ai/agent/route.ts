import { savePlans } from "@/lib/server/ai/agent-plans";
import { AgentRequest } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { runAgent } from "@/lib/server/ai/agent";
import { saveActions } from "@/lib/server/ai/agent-actions";
import { createRateLimit } from "@/lib/server/rate-limit";
// Each call spends the OpenAI key; anonymous accounts are free to create.
const limit = createRateLimit(120, 3600000);
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  limit(ctx.userId);
  const req = AgentRequest.parse(await request.json());
  const response = await runAgent(req, ctx);
  return {
    ...response,
    cards: await savePlans(ctx,response,req.source),
    actions: await saveActions(ctx, response.actions, req.source),
  };
});
