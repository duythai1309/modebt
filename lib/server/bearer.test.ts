import { afterEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ header: "", server: vi.fn(), client: vi.fn(), cookies: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(fake.header ? { authorization: fake.header } : {}),
  cookies: fake.cookies,
}));
vi.mock("@supabase/ssr", () => ({ createServerClient: fake.server }));
vi.mock("@supabase/supabase-js", () => ({ createClient: fake.client }));
import { createClient } from "./supabase";
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); fake.header = ""; });
it("uses bearer credentials without reading or writing cookies", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public");
  fake.header = "Bearer jwt";
  await createClient();
  expect(fake.client).toHaveBeenCalledWith(expect.any(String), "public", expect.objectContaining({
    global: { headers: { Authorization: "Bearer jwt" } },
  }));
  expect(fake.cookies).not.toHaveBeenCalled();
});
it("retains the cookie client", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public");
  fake.cookies.mockResolvedValue({ getAll: () => [], set: vi.fn() });
  await createClient();
  expect(fake.server).toHaveBeenCalled();
});
