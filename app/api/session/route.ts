import { createClient } from "@/lib/server/supabase";
import { route, HttpError } from "@/lib/server/http";
export const GET = route(async () => {
  const client = await createClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) throw new HttpError(401, "Bạn cần đăng nhập.");
  return {
    id: user.id,
    email: user.email ?? null,
    isAnonymous: user.is_anonymous === true,
  };
});
