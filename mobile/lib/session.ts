import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createClient,
  processLock,
  type SupabaseClient,
  type Session,
} from "@supabase/supabase-js";
let client: SupabaseClient | undefined;
export function supabase() {
  if (client) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key)
    throw new Error(
      "Chưa cấu hình kết nối sổ. Kiểm tra cấu hình Supabase công khai.",
    );
  client = createClient(url, key, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      lock: processLock,
    },
  });
  return client;
}
let pending: Promise<Session> | null = null;
export function ensureSession() {
  if (pending) return pending;
  pending = (async () => {
    const auth = supabase().auth;
    const current = await auth.getSession();
    if (current.error)
      throw new Error("Chưa tải được phiên sổ. Kiểm tra kết nối và thử lại.");
    if (current.data.session) return current.data.session;
    const created = await auth.signInAnonymously();
    if (created.error)
      throw new Error(
        "Chưa mở được phiên ẩn danh. Kiểm tra kết nối và thử lại.",
      );
    if (!created.data.session)
      throw new Error("Chưa mở được phiên sổ. Thử lại nhé.");
    return created.data.session;
  })().finally(() => {
    pending = null;
  });
  return pending;
}
export async function token() {
  return (await ensureSession()).access_token;
}
