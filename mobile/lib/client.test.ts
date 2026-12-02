import { expect, it, vi, beforeEach } from "vitest";
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("./session", () => ({
  token: vi.fn(),
  peekSession: vi.fn().mockResolvedValue(null),
}));
vi.mock("./mock", () => ({ mock: {} }));
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("window", { location: { origin: "http://localhost:8086" } });
});
it("B3 rechecks a negative cookie result rather than memoizing it forever", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 401 }))
    .mockResolvedValueOnce(
      Response.json({
        id: "user",
        email: "a@test.example",
        isAnonymous: false,
      }),
    );
  const { sharesWebSession } = await import("./client");
  expect(await sharesWebSession(fetcher)).toBe(false);
  expect(await sharesWebSession(fetcher)).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("B3 an offline probe throws instead of choosing an anonymous fallback", async () => {
  const { sharesWebSession } = await import("./client");
  await expect(
    sharesWebSession(vi.fn().mockRejectedValue(new Error("Offline"))),
  ).rejects.toThrow("Chưa kết nối được");
});

it("B3 prefers a permanent web identity over a separate local anonymous one", async () => {
  const { chooseIdentity } = await import("./session-choice");
  const cookie = {
    id: "web",
    email: "a@test.example",
    isAnonymous: false,
    source: "cookie" as const,
  };
  const local = {
    id: "temporary",
    email: null,
    isAnonymous: true,
    source: "local" as const,
  };
  expect(chooseIdentity(cookie, local)).toBe(cookie);
  expect(
    chooseIdentity(
      { ...cookie, isAnonymous: true },
      { ...local, isAnonymous: false },
    ),
  ).toMatchObject({ id: "temporary" });
});
