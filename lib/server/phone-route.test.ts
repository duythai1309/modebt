import { beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  rpc: vi.fn(),
  getUser: vi.fn(),
  cookieUser: vi.fn(),
  login: vi.fn(),
}));
vi.mock("./supabase", () => ({
  createAdminClient: () => ({ rpc: f.rpc }),
  createPhonePublicClient: () => ({ auth: { getUser: f.getUser } }),
  createClient: async () => ({ auth: { getUser: f.cookieUser } }),
}));
vi.mock("./phone-login", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loginPhone: f.login,
}));
import { POST } from "@/app/api/auth/phone/route";
beforeEach(() => {
  vi.clearAllMocks();
  f.rpc.mockResolvedValue({ data: true, error: null });
  f.cookieUser.mockResolvedValue({ data: { user: null }, error: null });
  f.login.mockImplementation(async (_phone, deps) => {
    await deps.currentUser();
    return { access_token: "public-access", refresh_token: "public-refresh" };
  });
});
function request(
  body = '{"phone":"0912345678"}',
  headers: Record<string, string> = {},
) {
  return new Request("http://test/api/auth/phone", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  });
}
it("returns only session tokens, no-store, and verifies bearer not cookies", async () => {
  f.getUser.mockResolvedValue({
    data: { user: { id: "anon", is_anonymous: true } },
    error: null,
  });
  const r = await POST(
    request(undefined, { Authorization: "Bearer old-session" }),
  );
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toBe("no-store");
  expect(await r.json()).toEqual({
    access_token: "public-access",
    refresh_token: "public-refresh",
  });
  expect(f.getUser).toHaveBeenCalledWith("old-session");
  expect(f.cookieUser).not.toHaveBeenCalled();
});
it.each(["{", "null", "[]", "{}"])(
  "malformed JSON/body %s is 400 and no-store",
  async (body) => {
    const r = await POST(request(body));
    expect(r.status).toBe(400);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(f.login).not.toHaveBeenCalled();
  },
);
it("invalid bearer never silently abandons anonymous ledger", async () => {
  f.getUser.mockResolvedValue({
    data: { user: null },
    error: { message: "bad" },
  });
  const r = await POST(request(undefined, { Authorization: "Bearer bad" }));
  expect(r.status).toBe(401);
  expect(r.headers.get("cache-control")).toBe("no-store");
});
it("accepts missing session for new devices and preserves cookie session otherwise", async () => {
  expect((await POST(request())).status).toBe(200);
  expect(f.cookieUser).toHaveBeenCalledOnce();
});
it("rate limits before parsing, blocks overlong bodies, hides infrastructure errors", async () => {
  f.rpc.mockResolvedValueOnce({ data: false, error: null });
  expect((await POST(request("{"))).status).toBe(429);
  expect((await POST(request("x".repeat(1025)))).status).toBe(413);
  f.rpc.mockResolvedValueOnce({
    data: null,
    error: { message: "admin-secret" },
  });
  const r = await POST(request());
  expect(r.status).toBe(503);
  expect(await r.text()).not.toContain("admin-secret");
  expect(r.headers.get("cache-control")).toBe("no-store");
});
