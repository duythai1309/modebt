import { beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ getSession: vi.fn(), setSession: vi.fn() }));
vi.mock("./auth", () => ({ auth: () => ({ auth: f }) }));
import { loginWithPhone } from "./phone-login";
beforeEach(() => {
  vi.clearAllMocks();
  f.getSession.mockResolvedValue({
    data: { session: { access_token: "old-anon" } },
    error: null,
  });
  f.setSession.mockResolvedValue({
    data: { session: { user: { id: "same" } } },
    error: null,
  });
});
it("sends canonical phone and previous bearer, then installs returned tokens", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      new Response('{"access_token":"new","refresh_token":"refresh"}'),
    );
  await loginWithPhone("0912 345 678", fetcher);
  expect(fetcher.mock.calls[0][1]).toMatchObject({
    headers: { Authorization: "Bearer old-anon" },
    body: '{"phone":"+84912345678"}',
  });
  expect(f.setSession).toHaveBeenCalledWith({
    access_token: "new",
    refresh_token: "refresh",
  });
});
it("does not overwrite session after API failure or invalid tokens", async () => {
  await expect(
    loginWithPhone(
      "0912345678",
      vi
        .fn()
        .mockResolvedValue(
          new Response('{"error":"Thử lại"}', { status: 429 }),
        ),
    ),
  ).rejects.toThrow("Thử lại");
  await expect(
    loginWithPhone("0912345678", vi.fn().mockResolvedValue(new Response("{}"))),
  ).rejects.toThrow("chưa hợp lệ");
  expect(f.setSession).not.toHaveBeenCalled();
});
it("rejects invalid phone before any request", async () => {
  const fetcher = vi.fn();
  await expect(loginWithPhone("123", fetcher)).rejects.toThrow("Việt Nam");
  expect(fetcher).not.toHaveBeenCalled();
});
