import { expect, it, vi, beforeEach } from "vitest";
const fake = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  verifyOtp: vi.fn(),
  signInAnonymously: vi.fn(),
  admin: {
    createUser: vi.fn(),
    updateUserById: vi.fn(),
    generateLink: vi.fn(),
  },
}));
vi.mock("./supabase", () => ({
  createClient: fake.createClient,
  createAdminClient: () => ({ auth: { admin: fake.admin } }),
}));
import { GET } from "@/app/api/session/route";
import { POST as temporary } from "@/app/api/session/temporary/route";
import { POST as phone } from "@/app/api/session/phone/route";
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
const phoneRequest = (value: string, headers: Record<string, string> = {}) =>
  new Request("http://local/api/session/phone", {
    method: "POST",
    headers,
    body: JSON.stringify({ phone: value }),
  });
it("phone login sets the session cookie for the number's account (no OTP)", async () => {
  fake.admin.createUser.mockResolvedValue({ error: { code: "email_exists" } });
  fake.admin.generateLink.mockResolvedValue({
    data: { properties: { hashed_token: "hash-1" } },
    error: null,
  });
  fake.verifyOtp.mockResolvedValue({ error: null });
  const r = await phone(phoneRequest("+84 912 345 678"));
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ mode: "existing", phone: "0912345678" });
  expect(fake.admin.generateLink).toHaveBeenCalledWith({
    type: "magiclink",
    email: "sdt0912345678@phone.modebt.test",
  });
  expect(fake.verifyOtp).toHaveBeenCalledWith({ token_hash: "hash-1", type: "email" });
  expect(fake.signInAnonymously).not.toHaveBeenCalled();
});
it("phone login hands bearer callers a token hash instead of a cookie", async () => {
  fake.getUser.mockResolvedValue({
    data: { user: { id: "anon", is_anonymous: true, user_metadata: {} } },
    error: null,
  });
  fake.admin.updateUserById.mockResolvedValue({ error: null });
  fake.admin.generateLink.mockResolvedValue({
    data: { properties: { hashed_token: "hash-2" } },
    error: null,
  });
  const r = await phone(phoneRequest("0912345678", { Authorization: "Bearer t" }));
  expect(await r.json()).toEqual({ mode: "upgrade", phone: "0912345678", tokenHash: "hash-2" });
  expect(fake.verifyOtp).not.toHaveBeenCalled();
});
it("phone login rejects invalid numbers and cross-origin posts", async () => {
  expect((await phone(phoneRequest("12345"))).status).toBe(400);
  expect((await phone(phoneRequest("0912345678", { Origin: "http://evil" }))).status).toBe(403);
  expect(fake.admin.generateLink).not.toHaveBeenCalled();
});
