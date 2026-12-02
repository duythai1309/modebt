import { HttpError } from "./http";
import { phoneEmail, type PhoneLoginResult } from "@/lib/core/phone-login";

type AuthError = { code?: string; name?: string; message?: string; status?: number } | null;
type User = {
  id: string;
  email?: string | null;
  is_anonymous?: boolean;
  user_metadata?: Record<string, unknown>;
};
export type PhoneAuth = {
  getUser(): Promise<{ data: { user: User | null }; error: AuthError }>;
};
export type PhoneAdmin = {
  createUser(value: {
    email: string;
    email_confirm: boolean;
    user_metadata: Record<string, unknown>;
  }): Promise<{ data?: { user?: { id: string } | null } | null; error: AuthError }>;
  deleteUser(id: string): Promise<{ error: AuthError }>;
  updateUserById(
    id: string,
    value: { email: string; email_confirm: boolean; user_metadata: Record<string, unknown> },
  ): Promise<{ error: AuthError }>;
  generateLink(value: { type: "magiclink"; email: string }): Promise<{
    data: { properties?: { hashed_token?: string } | null } | null;
    error: AuthError;
  }>;
};
const exists = (error: AuthError) =>
  ["email_exists", "user_already_exists", "identity_already_exists"].includes(
    error?.code ?? "",
  ) || /already (been )?registered|already exists/i.test(error?.message ?? "");
const missing = (error: AuthError) =>
  !error ||
  error.name === "AuthSessionMissingError" ||
  error.code === "session_not_found";

/**
 * Same number → same Supabase user on every device.
 * An anonymous caller's ledger is kept: its UID takes the number. A number that already has
 * an account opens that account (the temporary ledger stays behind, it is not merged).
 */
export async function phoneLogin(
  auth: PhoneAuth,
  admin: PhoneAdmin,
  phone: string,
): Promise<Required<Omit<PhoneLoginResult, "tokenHash">> & { tokenHash: string | null }> {
  const email = phoneEmail(phone);
  const current = await auth.getUser();
  if (current.error && !missing(current.error))
    throw new HttpError(503, "Chưa kết nối được. Bạn thử lại nhé.");
  const user = current.error ? null : current.data.user;
  if (user?.email === email) return { mode: "same", phone, tokenHash: null };
  let mode: PhoneLoginResult["mode"];
  if (user?.is_anonymous) {
    const upgraded = await admin.updateUserById(user.id, {
      email,
      email_confirm: true,
      user_metadata: { ...(user.user_metadata ?? {}), phone },
    });
    if (!upgraded.error) mode = "upgrade";
    else {
      // Supabase answers a taken email on update with a generic 500, not email_exists.
      // Probe with createUser: email_exists means the number has an account → open it.
      const probe = await admin.createUser({ email, email_confirm: true, user_metadata: { phone } });
      if (exists(probe.error)) mode = "existing";
      else {
        if (!probe.error && probe.data?.user?.id) await admin.deleteUser(probe.data.user.id);
        throw new HttpError(503, "Chưa gắn được số điện thoại. Sổ hiện tại vẫn giữ nguyên.");
      }
    }
  } else {
    const created = await admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { phone },
    });
    if (!created.error) mode = "new";
    else if (exists(created.error)) mode = "existing";
    else throw new HttpError(503, "Chưa mở được sổ cho số này. Bạn thử lại nhé.");
  }
  // A fresh session for the number's user, also after an upgrade (so the token is no longer anonymous).
  const link = await admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash)
    throw new HttpError(503, "Chưa mở được sổ cho số này. Bạn thử lại nhé.");
  return { mode, phone, tokenHash };
}
