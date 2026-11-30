import { createServerClient } from "@supabase/ssr";
import { createClient as supabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { HttpError } from "./http";
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new HttpError(503, "Chưa cấu hình dịch vụ đăng nhập");
  return { url, key };
}
export async function createClient() {
  const { url, key } = supabaseEnv();
  const authorization = (await headers()).get("authorization");
  if (authorization !== null) {
    if (!/^Bearer \S+$/i.test(authorization))
      throw new HttpError(401, "Vui lòng đăng nhập");
    return supabaseClient(url, key, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        for (const { name, value, options } of values)
          jar.set(name, value, options);
      },
    },
  });
}
export function createAdminClient() {
  if (typeof window !== "undefined") throw new Error("Chỉ dùng trên máy chủ");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new HttpError(503, "Chưa cấu hình dịch vụ dữ liệu");
  return supabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Separate public Auth client: verifyOtp must never run with service-role privileges
// or share a mutable session/cookies with another HTTP request.
export function createPhonePublicClient() {
  const { url, key } = supabaseEnv();
  return supabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
