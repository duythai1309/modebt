import { afterEach, beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  client: vi.fn(),
  out: vi.fn(),
  anonymous: vi.fn(),
  seed: vi.fn(),
}));
vi.mock("./auth", () => ({ auth: f.client }));
vi.mock("./api", () => ({ api: { seedDemo: f.seed } }));
import { openNewDemoLedger } from "./new-demo";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_MOCK", "0");
  f.client.mockReturnValue({
    auth: { signOut: f.out, signInAnonymously: f.anonymous },
  });
  f.out.mockResolvedValue({ error: null });
  f.anonymous.mockResolvedValue({
    data: { session: { user: { id: "new-user" } } },
    error: null,
  });
  f.seed.mockResolvedValue({ created: 52 });
});
afterEach(() => vi.unstubAllEnvs());
it("signs out only this device, obtains a new anonymous session, then seeds", async () => {
  const order: string[] = [];
  f.out.mockImplementation(async () => {
    order.push("out");
    return { error: null };
  });
  f.anonymous.mockImplementation(async () => {
    order.push("in");
    return { data: { session: { user: { id: "new" } } }, error: null };
  });
  f.seed.mockImplementation(async () => {
    order.push("seed");
    return { created: 52 };
  });
  await openNewDemoLedger();
  expect(order).toEqual(["out", "in", "seed"]);
  expect(f.out).toHaveBeenCalledWith({ scope: "local" });
});
it("coalesces simultaneous button clicks", async () => {
  const a = openNewDemoLedger(),
    b = openNewDemoLedger();
  expect(a).toBe(b);
  await a;
  expect(f.out).toHaveBeenCalledOnce();
  expect(f.seed).toHaveBeenCalledOnce();
});
it("blocks production before touching the current session", async () => {
  vi.stubEnv("NODE_ENV", "production");
  await expect(openNewDemoLedger()).rejects.toThrow("dev");
  expect(f.client).not.toHaveBeenCalled();
  expect(f.seed).not.toHaveBeenCalled();
});
it("does not seed if sign-out or anonymous sign-in fails", async () => {
  f.out.mockResolvedValueOnce({ error: new Error("Sign out failed") });
  await expect(openNewDemoLedger()).rejects.toThrow("Sign out failed");
  expect(f.anonymous).not.toHaveBeenCalled();
  f.anonymous.mockResolvedValueOnce({
    data: { session: null },
    error: new Error("Anonymous failed"),
  });
  await expect(openNewDemoLedger()).rejects.toThrow("Anonymous failed");
  expect(f.seed).not.toHaveBeenCalled();
});
it("reports seed failure while keeping the new session and allowing another attempt", async () => {
  f.seed.mockRejectedValueOnce(new Error("Seed failed"));
  await expect(openNewDemoLedger()).rejects.toThrow("Seed failed");
  expect(f.out).toHaveBeenCalledOnce();
  await expect(openNewDemoLedger()).resolves.toEqual({ created: 52 });
});
