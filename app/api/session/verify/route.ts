import { z } from "zod";
import { createClient } from "@/lib/server/supabase";
import { route, HttpError } from "@/lib/server/http";
import { sameOrigin } from "@/lib/server/session-login";
export const POST = route(async (request: Request) => {
  sameOrigin(request);
  const body = z
    .strictObject({
      email: z.email(),
      token: z.string().regex(/^[0-9]{6,8}$/),
      type: z.enum(["email", "email_change"]),
    })
    .parse(await request.json());
  const client = await createClient();
  const { error } = await client.auth.verifyOtp(body);
  if (error)
    throw new HttpError(400, "Mã không đúng hoặc đã hết hạn. Bạn thử lại nhé.");
  return { ok: true };
});
