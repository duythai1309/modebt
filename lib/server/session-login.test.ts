import { expect, it, vi, beforeEach } from "vitest";
const fake = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  verifyOtp: vi.fn(),
  signInAnonymously: vi.fn(),
}));
vi.mock("./supabase", () => ({ createClient: fake.createClient }));
import { GET } from "@/app/api/session/route";
import { POST as temporary } from "@/app/api/session/temporary/route";
import { POST as verify } from "@/app/api/session/verify/route";
beforeEach(() => {
  vi.clearAllMocks();
  fake.createClient.mockResolvedValue({
    auth: {
      getUser: fake.getUser,
      verifyOtp: fake.verifyOtp,
      signInAnonymously: fake.signInAnonymously,
    },
  });
  fake.getUser.mockResolvedValue({
    data: { user: null },
    error: { name: "AuthSessionMissingError" },
  });
  fake.signInAnonymously.mockResolvedValue({ error: null });
});
it("cookie probe never creates an anonymous account and returns identity only when authenticated", async () => {
  expect((await GET()).status).toBe(401);
  expect(fake.signInAnonymously).not.toHaveBeenCalled();
  fake.getUser.mockResolvedValue({
    data: {
      user: { id: "signed", email: "a@example.test", is_anonymous: false },
    },
    error: null,
  });
  expect(await (await GET()).json()).toEqual({
    id: "signed",
    email: "a@example.test",
    isAnonymous: false,
  });
});
it("temporary accounts require an explicit same-origin POST and never fall through on network error", async () => {
  expect(
    (
      await temporary(
        new Request("http://local/api/session/temporary", {
          method: "POST",
          headers: { Origin: "http://evil" },
        }),
      )
    ).status,
  ).toBe(403);
  fake.getUser.mockResolvedValue({
    data: { user: null },
    error: { name: "AuthRetryableFetchError" },
  });
  expect(
    (
      await temporary(
        new Request("http://local/api/session/temporary", { method: "POST" }),
      )
    ).status,
  ).toBe(503);
  expect(fake.signInAnonymously).not.toHaveBeenCalled();
});
it("verifies an upgrade OTP with email_change without another sign-in", async () => {
  fake.verifyOtp.mockResolvedValue({ error: null });
  const body = {
    email: "a@example.test",
    token: "123456",
    type: "email_change",
  };
  expect(
    (
      await verify(
        new Request("http://local/api/session/verify", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      )
    ).status,
  ).toBe(200);
  expect(fake.verifyOtp).toHaveBeenCalledWith(body);
  expect(fake.signInAnonymously).not.toHaveBeenCalled();
});
