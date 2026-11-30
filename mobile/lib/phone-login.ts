import { supabase } from "./session";

export async function loginWithPhone(
  phone: string,
  base: string,
  fetcher: typeof fetch = fetch,
) {
  const auth = supabase().auth;
  const current = await auth.getSession();
  if (current.error) throw current.error;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (current.data.session)
    headers.Authorization = "Bearer " + current.data.session.access_token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetcher(base.replace(/\/$/, "") + "/api/auth/phone", {
      method: "POST",
      headers,
      body: JSON.stringify({ phone }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(
        typeof body?.error === "string"
          ? body.error
          : "Chưa đăng nhập được. Bạn thử lại nhé.",
      );
    if (
      typeof body?.access_token !== "string" || !body.access_token ||
      typeof body?.refresh_token !== "string" || !body.refresh_token
    )
      throw new Error("Phiên đăng nhập không hợp lệ. Bạn thử lại nhé.");
    const result = await auth.setSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token,
    });
    if (result.error) throw result.error;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error("Kết nối quá lâu. Bạn thử lại nhé.");
    if (error instanceof TypeError)
      throw new Error("Chưa kết nối được. Bạn kiểm tra mạng và thử lại nhé.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
