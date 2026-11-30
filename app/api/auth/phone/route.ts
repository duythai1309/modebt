import { route, HttpError } from "@/lib/server/http";
import {
  createAdminClient,
  createClient,
  createPhonePublicClient,
} from "@/lib/server/supabase";
import { loginPhone, phoneLimit } from "@/lib/server/phone-login";
export const runtime = "nodejs";
export const POST = route(async (request: Request) => {
  const admin = createAdminClient();
  // Deployment edge must overwrite X-Forwarded-For; never use client phone as IP.
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  await phoneLimit(admin, `ip:${ip}`, 60);
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new HttpError(415, "Vui lòng gửi dữ liệu JSON.");
  if (Number(request.headers.get("content-length") ?? 0) > 1024)
    throw new HttpError(413, "Dữ liệu quá dài.");
  const text = await request.text();
  if (text.length > 1024) throw new HttpError(413, "Dữ liệu quá dài.");
  const body: unknown = JSON.parse(text);
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !("phone" in body)
  )
    throw new HttpError(400, "Vui lòng nhập số điện thoại.");
  const publicClient = createPhonePublicClient();
  return loginPhone(body.phone, {
    admin,
    publicClient,
    currentUser: async () => {
      const authorization = request.headers.get("authorization");
      if (authorization !== null) {
        if (!/^Bearer \S+$/i.test(authorization))
          throw new HttpError(
            401,
            "Phiên hiện tại không hợp lệ. Bạn thử mở lại ứng dụng.",
          );
        const { data, error } = await publicClient.auth.getUser(
          authorization.slice(7),
        );
        if (error || !data.user)
          throw new HttpError(
            401,
            "Phiên hiện tại đã hết hạn. Bạn mở lại ứng dụng rồi thử lại.",
          );
        return data.user;
      }
      const cookieClient = await createClient();
      const { data, error } = await cookieClient.auth.getUser();
      if (error && error.name !== "AuthSessionMissingError")
        throw new HttpError(
          401,
          "Phiên hiện tại đã hết hạn. Bạn tải lại trang rồi thử lại.",
        );
      return data.user;
    },
  });
});
