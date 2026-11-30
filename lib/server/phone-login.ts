import { createHash } from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { normalizePhone } from "@/lib/phone";
import { HttpError } from "./http";

const unavailable = () =>
  new HttpError(503, "Chưa đăng nhập được. Bạn thử lại sau ít phút.");
export const phoneEmail = (phone: string) =>
  `phone-${phone.slice(1)}@accounts.modebt.invalid`;
type Dependencies = {
  admin: SupabaseClient;
  publicClient: SupabaseClient;
  currentUser: () => Promise<User | null>;
};
export async function phoneLimit(
  admin: SupabaseClient,
  key: string,
  limit: number,
) {
  const { data, error } = await admin.rpc("modebt_phone_rate_limit", {
    p_key: createHash("sha256").update(key).digest("hex"),
    p_limit: limit,
    p_window_seconds: 900,
  });
  if (error || typeof data !== "boolean") throw unavailable();
  if (!data)
    throw new HttpError(
      429,
      "Bạn đã thử nhiều lần. Vui lòng thử lại sau 15 phút.",
    );
}
function missing(error: { status?: number; code?: string } | null) {
  return error?.status === 404 || error?.code === "user_not_found";
}
async function provision(admin: SupabaseClient, id: string, phone: string) {
  const email = phoneEmail(phone);
  let result = await admin.auth.admin.getUserById(id);
  if (result.error && !missing(result.error)) throw unavailable();
  let user = result.data.user;
  if (!user) {
    if (!missing(result.error)) throw unavailable();
    const created = await admin.auth.admin.createUser({
      id,
      email,
      email_confirm: true,
      user_metadata: { modebt_phone: phone },
    });
    if (created.error) {
      // Another worker may have provisioned the reserved UUID. Re-read ONLY that
      // UUID; never steal an unrelated email account or release the reservation.
      result = await admin.auth.admin.getUserById(id);
      if (result.error || !result.data.user) throw unavailable();
      user = result.data.user;
    } else user = created.data.user;
  }
  if (!user || user.id !== id) throw unavailable();
  // Verified legacy email users keep their existing identity/email and ledger.
  // The service-only registry has already chosen this UUID. Only fresh or
  // anonymous accounts receive the deterministic internal email.
  const targetEmail = !user.is_anonymous && user.email ? user.email : email;
  if (targetEmail.endsWith("@accounts.modebt.invalid") && targetEmail !== email)
    throw new HttpError(
      409,
      "Tài khoản chưa liên kết được. Bạn thử lại hoặc liên hệ hỗ trợ.",
    );
  if (
    user.email !== targetEmail ||
    user.user_metadata.modebt_phone !== phone ||
    !user.email_confirmed_at ||
    user.is_anonymous
  ) {
    const updated = await admin.auth.admin.updateUserById(id, {
      email: targetEmail,
      email_confirm: true,
      user_metadata: { ...user.user_metadata, modebt_phone: phone },
    });
    if (
      updated.error ||
      updated.data.user?.id !== id ||
      updated.data.user.email !== targetEmail ||
      updated.data.user.user_metadata.modebt_phone !== phone
    )
      throw unavailable();
  }
  return targetEmail;
}
export async function loginPhone(raw: unknown, deps: Dependencies) {
  const phone = normalizePhone(raw);
  if (!phone)
    throw new HttpError(
      400,
      "Nhập số di động Việt Nam gồm 10 số, ví dụ 0912 345 678.",
    );
  await phoneLimit(deps.admin, `phone:${phone}`, 20);
  const current = await deps.currentUser();
  const claim = await deps.admin.rpc("modebt_claim_phone", {
    p_phone: phone,
    p_candidate_user_id: current?.id ?? null,
  });
  if (
    claim.error ||
    typeof claim.data !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      claim.data,
    )
  )
    throw unavailable();
  const id = claim.data;
  const email = await provision(deps.admin, id, phone);
  // Concurrent magic links can invalidate each other. A small bounded retry is
  // safe because identity was durably reserved before any Auth operation.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await deps.admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (
      error ||
      data.user?.id !== id ||
      data.user.email !== email ||
      !data.properties?.hashed_token
    )
      throw unavailable();
    const verified = await deps.publicClient.auth.verifyOtp({
      token_hash: data.properties.hashed_token,
      type: "email",
    });
    if (verified.error) {
      if (
        ["otp_expired", "otp_disabled", "validation_failed"].includes(
          verified.error.code ?? "",
        ) &&
        attempt < 2
      )
        continue;
      throw unavailable();
    }
    const session = verified.data.session;
    if (
      !session?.access_token ||
      !session.refresh_token ||
      session.user.id !== id ||
      session.user.email !== email ||
      session.user.user_metadata.modebt_phone !== phone ||
      session.user.is_anonymous
    )
      throw unavailable();
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    };
  }
  throw unavailable();
}
