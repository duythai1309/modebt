import { AgentRequest } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { runAgent } from "@/lib/server/ai/agent";
import { saveActions } from "@/lib/server/ai/agent-actions";
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  const req = AgentRequest.parse(await request.json());
  const response = await runAgent(req, ctx);
  return {
    ...response,
    actions: await saveActions(ctx, response.actions, req.source),
  };
});
