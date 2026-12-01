import { afterEach, beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  shop: vi.fn(),
  list: vi.fn(),
  seed: vi.fn(),
  changed: vi.fn(),
  locks: vi.fn(),
}));
vi.mock("./api", () => ({
  api: { getShop: f.shop, listCustomers: f.list, seedDemo: f.seed },
}));
vi.mock("./useLedgerLoad", () => ({ ledgerChanged: f.changed }));
let seeded = false;
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
  seeded = false;
  f.shop.mockResolvedValue({ id: "shop" });
  f.list.mockImplementation(async () => (seeded ? [{ id: "party" }] : []));
  f.seed.mockImplementation(async () => {
    seeded = true;
    return { created: 52 };
  });
  let tail = Promise.resolve();
  f.locks.mockImplementation((_name, run) => {
    const result = tail.then(run);
    tail = result.catch(() => {});
    return result;
  });
  vi.stubGlobal("navigator", { locks: { request: f.locks } });
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("dev empty ledger seeds once across simultaneous routes and repeated calls", async () => {
  const { ensureDevDemo } = await import("./auto-demo");
  await Promise.all([ensureDevDemo("user"), ensureDevDemo("user")]);
  await ensureDevDemo("user");
  expect(f.seed).toHaveBeenCalledOnce();
  expect(f.changed).toHaveBeenCalledOnce();
  expect(f.list).toHaveBeenCalledWith({ role: "customer" });
  expect(f.list).toHaveBeenCalledWith({ role: "supplier" });
});
it("production does not read or seed data", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const { ensureDevDemo } = await import("./auto-demo");
  await ensureDevDemo("user");
  expect(f.shop).not.toHaveBeenCalled();
  expect(f.seed).not.toHaveBeenCalled();
});
it.each(["customer", "supplier"])(
  "existing %s prevents seeding",
  async (role) => {
    f.list.mockImplementation(async (q) =>
      q.role === role ? [{ id: "existing" }] : [],
    );
    const { ensureDevDemo } = await import("./auto-demo");
    await ensureDevDemo("user");
    expect(f.seed).not.toHaveBeenCalled();
    expect(f.changed).not.toHaveBeenCalled();
  },
);
it("two module instances representing tabs share a ledger lock", async () => {
  const first = await import("./auto-demo");
  vi.resetModules();
  const second = await import("./auto-demo");
  await Promise.all([
    first.ensureDevDemo("user"),
    second.ensureDevDemo("user"),
  ]);
  expect(f.seed).toHaveBeenCalledOnce();
  expect(f.changed).toHaveBeenCalledTimes(2);
  expect(f.locks.mock.calls.map((c) => c[0])).toEqual([
    "modebt-dev-demo:shop",
    "modebt-dev-demo:shop",
  ]);
});
it("409 is success and not retried by another tab", async () => {
  f.seed.mockRejectedValue({ status: 409 });
  const first = await import("./auto-demo");
  await first.ensureDevDemo("user");
  vi.resetModules();
  const second = await import("./auto-demo");
  await second.ensureDevDemo("user");
  expect(f.seed).toHaveBeenCalledOnce();
  expect(f.changed).toHaveBeenCalledTimes(2);
});
it("a failed seed releases the lock and can be retried", async () => {
  f.seed.mockRejectedValueOnce(new Error("offline"));
  const { ensureDevDemo } = await import("./auto-demo");
  await expect(ensureDevDemo("user")).rejects.toThrow("offline");
  await ensureDevDemo("user");
  expect(f.seed).toHaveBeenCalledTimes(2);
  expect(f.changed).toHaveBeenCalledOnce();
});
