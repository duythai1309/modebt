import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getSession: vi.fn(), setSession: vi.fn() }));
vi.mock("./session", () => ({ supabase: () => ({ auth: mocks }) }));
import { loginWithPhone } from "./phone-login";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: "anonymous" } }, error: null });
  mocks.setSession.mockResolvedValue({ error: null });
});
it("sends the previous session for ledger preservation and persists returned credentials", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "access", refresh_token: "refresh" })));
  await loginWithPhone("0901234567", "https://modebt.example/", fetcher);
  expect(fetcher).toHaveBeenCalledWith("https://modebt.example/api/auth/phone", expect.objectContaining({
    headers: { "Content-Type": "application/json", Authorization: "Bearer anonymous" },
    body: JSON.stringify({ phone: "0901234567" }),
  }));
  expect(mocks.setSession).toHaveBeenCalledWith({ access_token: "access", refresh_token: "refresh" });
});
it("supports first login without an existing session", async () => {
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "a", refresh_token: "r" })));
  await loginWithPhone("0901234567", "https://modebt.example", fetcher);
  expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty("Authorization");
});
it("leaves the previous session intact on server errors and malformed credentials", async () => {
  const fail = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Số điện thoại không hợp lệ" }), { status: 400 }));
  await expect(loginWithPhone("bad", "https://modebt.example", fail)).rejects.toThrow("Số điện thoại không hợp lệ");
  const invalid = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "only" })));
  await expect(loginWithPhone("0901234567", "https://modebt.example", invalid)).rejects.toThrow("Phiên đăng nhập không hợp lệ");
  expect(mocks.setSession).not.toHaveBeenCalled();
});
it("reports persistence errors to the caller", async () => {
  mocks.setSession.mockResolvedValue({ error: new Error("Chưa lưu được phiên") });
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "a", refresh_token: "r" })));
  await expect(loginWithPhone("0901234567", "https://modebt.example", fetcher)).rejects.toThrow("Chưa lưu được phiên");
});
it("reports network failures in Vietnamese without replacing the previous session", async () => {
  const fetcher = vi.fn().mockRejectedValue(new TypeError("Network request failed"));
  await expect(loginWithPhone("0901234567", "https://modebt.example", fetcher))
    .rejects.toThrow("Chưa kết nối được");
  expect(mocks.setSession).not.toHaveBeenCalled();
});
