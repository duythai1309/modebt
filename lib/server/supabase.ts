import { createServerClient } from "@supabase/ssr";
import { createClient as supabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { HttpError } from "./http";
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new HttpError(503, "Chưa cấu hình dịch vụ đăng nhập");
  return { url, key };
}
export async function createClient() {
  const { url, key } = supabaseEnv();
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
