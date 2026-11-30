import { auth } from "./auth";
import { normalizePhone } from "@/lib/phone";
export async function loginWithPhone(
  raw: string,
  fetcher: typeof fetch = fetch,
) {
  const phone = normalizePhone(raw);
  if (!phone)
    throw new Error("Nhập số di động Việt Nam gồm 10 số, ví dụ 0912 345 678.");
  const client = auth();
  const current = await client.auth.getSession();
  if (current.error)
    throw new Error(
      "Chưa đọc được phiên hiện tại. Bạn tải lại trang rồi thử lại.",
    );
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (current.data.session)
    headers.Authorization = `Bearer ${current.data.session.access_token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetcher("/api/auth/phone", {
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
      typeof body?.access_token !== "string" ||
      !body.access_token ||
      typeof body?.refresh_token !== "string" ||
      !body.refresh_token
    )
      throw new Error("Phiên đăng nhập chưa hợp lệ. Bạn thử lại nhé.");
    const result = await client.auth.setSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token,
    });
    if (result.error || !result.data.session)
      throw new Error("Chưa lưu được phiên đăng nhập. Bạn thử lại nhé.");
    return result.data.session;
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException)
      throw new Error("Chưa kết nối được. Bạn kiểm tra mạng và thử lại nhé.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
