/** One flow shared by the web login and /ai. Upgrade an anonymous UID before signing in elsewhere. */
type Auth = {
  getUser(): Promise<{
    data: { user: { is_anonymous?: boolean } | null };
    error: unknown;
  }>;
  updateUser(
    value: { email: string },
    options: { emailRedirectTo: string },
  ): Promise<{ error: unknown }>;
  signInWithOtp(value: {
    email: string;
    options: { shouldCreateUser: boolean; emailRedirectTo: string };
  }): Promise<{ error: unknown }>;
};
export type EmailLoginResult = {
  mode: "upgrade" | "existing" | "login";
  verificationType: "email_change" | "email";
  notice: string;
};
export async function sendEmailLogin(
  auth: Auth,
  email: string,
  redirect: string,
): Promise<EmailLoginResult> {
  const current = await auth.getUser();
  // A missing session is normal on /login. Other lookup failures must not abandon a ledger.
  const code = (current.error as { code?: string; name?: string } | null)?.code;
  if (
    current.error &&
    !["session_not_found"].includes(code ?? "") &&
    (current.error as { name?: string }).name !== "AuthSessionMissingError"
  )
    throw new Error("Chưa kết nối được. Bạn thử lại nhé.");
  if (current.data.user?.is_anonymous) {
    const upgraded = await auth.updateUser(
      { email },
      { emailRedirectTo: redirect },
    );
    if (!upgraded.error)
      return {
        mode: "upgrade",
        verificationType: "email_change",
        notice: "Xác nhận email để giữ nguyên sổ và lịch sử hiện tại của bạn.",
      };
    const collision = [
      "email_exists",
      "user_already_exists",
      "identity_already_exists",
    ].includes((upgraded.error as { code?: string }).code ?? "");
    if (!collision)
      throw new Error(
        "Chưa gửi được email xác nhận. Sổ tạm của bạn vẫn được giữ nguyên.",
      );
    const login = await auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: redirect },
    });
    if (login.error)
      throw new Error("Chưa gửi được link đăng nhập. Bạn thử lại nhé.");
    return {
      mode: "existing",
      verificationType: "email",
      notice:
        "Email này đã có tài khoản. Khi đăng nhập, bạn sẽ mở sổ của tài khoản đó. Sổ tạm và lịch sử hiện tại không được gộp; vẫn nằm ở tài khoản tạm.",
    };
  }
  const login = await auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: redirect },
  });
  if (login.error)
    throw new Error("Chưa gửi được link đăng nhập. Bạn thử lại nhé.");
  return {
    mode: "login",
    verificationType: "email",
    notice:
      "Đăng nhập cùng email trên điện thoại và máy tính để mở cùng sổ và lịch sử.",
  };
}
export function safeLoginNext(value: string | null) {
  return value === "/ai" ? "/ai" : "/so";
}
