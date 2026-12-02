import { z } from "zod";
import { createAdminClient, createClient } from "@/lib/server/supabase";
import { route, HttpError } from "@/lib/server/http";
import { sameOrigin } from "@/lib/server/session-login";
import { phoneLogin } from "@/lib/server/phone-login";
import { normalizePhone } from "@/lib/core/phone-login";
// Demo login by phone number only (no OTP). Cookie callers get the session cookie set here;
// bearer callers (native app) get a one-time token hash to verify on the device.
export const POST = route(async (request: Request) => {
  sameOrigin(request);
  const body = z
    .strictObject({ phone: z.string().max(20) })
    .parse(await request.json());
  const phone = normalizePhone(body.phone);
  if (!phone)
    throw new HttpError(400, "Số điện thoại chưa đúng. Bạn nhập 10 số, ví dụ 0912 345 678.");
  const bearer = request.headers.has("authorization");
  const client = await createClient();
  const result = await phoneLogin(client.auth, createAdminClient().auth.admin, phone);
  if (bearer) return { mode: result.mode, phone, tokenHash: result.tokenHash };
  if (result.tokenHash) {
    const { error } = await client.auth.verifyOtp({
      token_hash: result.tokenHash,
      type: "email",
    });
    if (error) throw new HttpError(503, "Chưa mở được sổ cho số này. Bạn thử lại nhé.");
  }
  return { mode: result.mode, phone };
});
