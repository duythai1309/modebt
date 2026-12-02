import { z } from "zod";
import { AgentMessage } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route, HttpError } from "@/lib/server/http";
import { imageFile } from "@/lib/server/ai/vision";
import { agentImage } from "@/lib/server/ai/agent-image";
import { createRateLimit } from "@/lib/server/rate-limit";
const limit = createRateLimit(20, 3600000);
export const POST = route(async (request: Request) => {
  const ctx = await requireShop();
  limit(ctx.userId);
  if (Number(request.headers.get("content-length")) > 8 * 1024 * 1024 + 65536)
    throw new HttpError(413);
  const form = await request.formData();
  const text = z
    .string()
    .max(1000)
    .parse(form.get("text") ?? "");
  if (form.has("messages"))
    z.array(AgentMessage)
      .max(20)
      .parse(JSON.parse(String(form.get("messages"))));
  return agentImage(imageFile(form.get("image")), text, ctx);
});
