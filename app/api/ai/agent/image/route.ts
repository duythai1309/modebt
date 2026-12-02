import { z } from "zod";
import { AgentMessage } from "@/lib/contracts";
import { requireShop } from "@/lib/server/auth";
import { route, HttpError } from "@/lib/server/http";
import { imageFile } from "@/lib/server/ai/vision";
import { agentImage } from "@/lib/server/ai/agent-image";
import { createRateLimit } from "@/lib/server/rate-limit";
import type { AgentImageEvent } from "@/lib/contracts";
const NDJSON = "application/x-ndjson";
/** Round 15: `Accept: application/x-ndjson` streams {stage:"draft"} then {stage:"final"}.
 * The response is only committed once the first event exists, so a failure before any event
 * keeps its normal HTTP status; a failure after the draft becomes {stage:"error"}. */
function progressive(run: (onDraft: (r: AgentImageEvent) => void) => Promise<unknown>) {
  return new Promise<Response>((resolve, reject) => {
    const encoder = new TextEncoder();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
    let started = false,
      closed = false;
    const send = (event: AgentImageEvent) => {
      if (closed) return;
      controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      if (!started) {
        started = true;
        resolve(new Response(stream, { headers: { "Content-Type": NDJSON, "Cache-Control": "no-store" } }));
      }
    };
    run(send).then(
      (final) => {
        send({ stage: "final", response: final as Extract<AgentImageEvent, { stage: "final" }>["response"] });
        closed = true;
        controller.close();
      },
      (error) => {
        if (!started) return reject(error);
        send({
          stage: "error",
          error: error instanceof HttpError ? error.message : "Có lỗi xảy ra. Vui lòng thử lại.",
        });
        closed = true;
        controller.close();
      },
    );
  });
}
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
  const image = imageFile(form.get("image"));
  if ((request.headers.get("accept") ?? "").includes(NDJSON))
    return progressive((send) =>
      agentImage(image, text, ctx, (response) => send({ stage: "draft", response })),
    );
  return agentImage(image, text, ctx);
});
