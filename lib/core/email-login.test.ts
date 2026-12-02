import { expect, it, vi } from "vitest";
import { sendEmailLogin } from "./email-login";
const fixture = (anonymous = true) => ({
  getUser: vi.fn().mockResolvedValue({
    data: { user: { id: "same-user", is_anonymous: anonymous } },
    error: null,
  }),
  updateUser: vi.fn().mockResolvedValue({ error: null }),
  signInWithOtp: vi.fn().mockResolvedValue({ error: null }),
});
it("B4 upgrades an anonymous identity instead of replacing its user/shop", async () => {
  const auth = fixture();
  expect(
    await sendEmailLogin(
      auth,
      "a@example.test",
      "https://example.test/auth/callback",
    ),
  ).toMatchObject({ mode: "upgrade", verificationType: "email_change" });
  expect(auth.updateUser).toHaveBeenCalledWith(
    { email: "a@example.test" },
    { emailRedirectTo: "https://example.test/auth/callback" },
  );
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
});
it("B4 signs into an existing email only on a recognized collision and warns that ledgers stay separate", async () => {
  const auth = fixture();
  auth.updateUser.mockResolvedValue({ error: { code: "email_exists" } });
  const r = await sendEmailLogin(
    auth,
    "a@example.test",
    "https://example.test/auth/callback",
  );
  expect(r.mode).toBe("existing");
  expect(r.notice).toContain("không được gộp");
  expect(auth.signInWithOtp).toHaveBeenCalledWith({
    email: "a@example.test",
    options: {
      shouldCreateUser: false,
      emailRedirectTo: "https://example.test/auth/callback",
    },
  });
});
it("B4 never turns a network/update failure into another sign-in", async () => {
  const auth = fixture();
  auth.updateUser.mockResolvedValue({ error: { code: "network_error" } });
  await expect(
    sendEmailLogin(auth, "a@example.test", "https://example.test"),
  ).rejects.toThrow();
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
});
