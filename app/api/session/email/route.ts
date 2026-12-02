import { z } from "zod";
import { createClient } from "@/lib/server/supabase";
import { route } from "@/lib/server/http";
import { sameOrigin } from "@/lib/server/session-login";
import { sendEmailLogin } from "@/lib/core/email-login";
export const POST = route(async (request: Request) => {
  sameOrigin(request);
  const { email } = z
    .strictObject({ email: z.email() })
    .parse(await request.json());
  const client = await createClient();
  return sendEmailLogin(
    client.auth,
    email,
    `${new URL(request.url).origin}/auth/callback?next=/ai`,
  );
});
