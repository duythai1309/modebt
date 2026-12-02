import { expect, it, vi } from "vitest";
import { phoneLogin, type PhoneAdmin } from "./phone-login";
const EMAIL = "sdt0912345678@phone.modebt.test";
function setup(user: Record<string, unknown> | null, error: unknown = null) {
  const auth = { getUser: vi.fn().mockResolvedValue({ data: { user }, error }) };
  const admin = {
    createUser: vi.fn().mockResolvedValue({ data: { user: { id: "created" } }, error: null }),
    deleteUser: vi.fn().mockResolvedValue({ error: null }),
    updateUserById: vi.fn().mockResolvedValue({ error: null }),
    generateLink: vi.fn().mockResolvedValue({ data: { properties: { hashed_token: "h" } }, error: null }),
  } satisfies PhoneAdmin;
  return { auth, admin };
}
it("keeps an anonymous ledger: its UID takes the number", async () => {
  const { auth, admin } = setup({ id: "anon", is_anonymous: true, user_metadata: { a: 1 } });
  expect(await phoneLogin(auth, admin, "0912345678")).toEqual({ mode: "upgrade", phone: "0912345678", tokenHash: "h" });
  expect(admin.updateUserById).toHaveBeenCalledWith("anon", {
    email: EMAIL,
    email_confirm: true,
    user_metadata: { a: 1, phone: "0912345678" },
  });
  expect(admin.createUser).not.toHaveBeenCalled();
});
it("opens the existing account when the number is already used (second device)", async () => {
  const { auth, admin } = setup({ id: "anon2", is_anonymous: true });
  // Real Supabase: a taken email on update is a generic 500, so existence is probed with createUser.
  admin.updateUserById.mockResolvedValue({ error: { status: 500, name: "AuthRetryableFetchError" } });
  admin.createUser.mockResolvedValue({ data: null, error: { code: "email_exists" } });
  expect((await phoneLogin(auth, admin, "0912345678")).mode).toBe("existing");
  expect(admin.generateLink).toHaveBeenCalledWith({ type: "magiclink", email: EMAIL });
});
it("creates an account when nobody is signed in, or reuses it", async () => {
  const missing = setup(null, { name: "AuthSessionMissingError" });
  expect((await phoneLogin(missing.auth, missing.admin, "0912345678")).mode).toBe("new");
  missing.admin.createUser.mockResolvedValue({ error: { message: "A user with this email address has already been registered" } });
  expect((await phoneLogin(missing.auth, missing.admin, "0912345678")).mode).toBe("existing");
});
it("does nothing when already signed in with that number", async () => {
  const { auth, admin } = setup({ id: "u", email: EMAIL });
  expect(await phoneLogin(auth, admin, "0912345678")).toEqual({ mode: "same", phone: "0912345678", tokenHash: null });
  expect(admin.generateLink).not.toHaveBeenCalled();
});
it("never switches account on a network error", async () => {
  const net = setup(null, { name: "AuthRetryableFetchError" });
  await expect(phoneLogin(net.auth, net.admin, "0912345678")).rejects.toMatchObject({ status: 503 });
  const up = setup({ id: "anon", is_anonymous: true });
  up.admin.updateUserById.mockResolvedValue({ error: { code: "unexpected_failure" } });
  await expect(phoneLogin(up.auth, up.admin, "0912345678")).rejects.toMatchObject({ status: 503 });
  expect(up.admin.deleteUser).toHaveBeenCalledWith("created");
  expect(up.admin.generateLink).not.toHaveBeenCalled();
});
