vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
import { it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  createClient: vi.fn(),
}));
vi.mock("react-native-url-polyfill/auto", () => ({}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createClient,
  processLock: vi.fn(),
}));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  process.env.EXPO_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "public-test-key";
  mocks.createClient.mockReturnValue({
    auth: {
      getSession: mocks.getSession,
      signInAnonymously: mocks.signInAnonymously,
    },
  });
});
it("reuses a saved anonymous session and persists through AsyncStorage", async () => {
  mocks.getSession.mockResolvedValue({
    data: { session: { access_token: "saved" } },
    error: null,
  });
  const { ensureSession } = await import("./session");
  expect((await ensureSession()).access_token).toBe("saved");
  expect(mocks.signInAnonymously).not.toHaveBeenCalled();
  expect(mocks.createClient).toHaveBeenCalledWith(
    "https://example.supabase.co",
    "public-test-key",
    expect.objectContaining({
      auth: expect.objectContaining({
        persistSession: true,
        detectSessionInUrl: true,
      }),
    }),
  );
});
it("shares concurrent anonymous sign-ins and permits retry after an error", async () => {
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signInAnonymously
    .mockResolvedValueOnce({
      data: { session: null },
      error: new Error("Offline"),
    })
    .mockResolvedValueOnce({
      data: { session: { access_token: "new" } },
      error: null,
    });
  const { ensureSession } = await import("./session");
  const a = ensureSession(true),
    b = ensureSession(true);
  expect(a).toBe(b);
  await expect(a).rejects.toThrow("Chưa mở được phiên ẩn danh");
  expect((await ensureSession(true)).access_token).toBe("new");
  expect(mocks.signInAnonymously).toHaveBeenCalledTimes(2);
});

it("B3 never creates an anonymous identity without a deliberate choice", async () => {
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  const { ensureSession } = await import("./session");
  await expect(ensureSession()).rejects.toThrow("sổ tạm");
  expect(mocks.signInAnonymously).not.toHaveBeenCalled();
});
