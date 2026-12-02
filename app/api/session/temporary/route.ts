import { createClient } from "@/lib/server/supabase";
import { route, HttpError } from "@/lib/server/http";
import { sameOrigin } from "@/lib/server/session-login";
export const POST = route(async (request: Request) => {
  sameOrigin(request);
  const client = await createClient();
  const {
    data: { user },
    error: lookup,
  } = await client.auth.getUser();
  if (
    lookup &&
    lookup.name !== "AuthSessionMissingError" &&
    lookup.code !== "session_not_found"
  )
    throw new HttpError(503, "Chưa kết nối được. Bạn thử lại nhé.");
  if (user) return { ok: true };
  const { error } = await client.auth.signInAnonymously();
  if (error) throw new HttpError(503, "Chưa mở được sổ tạm. Bạn thử lại nhé.");
  return { ok: true };
});
