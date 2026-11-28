import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const fake = vi.hoisted(() => ({ getUser: vi.fn(), options: null as unknown }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, options: unknown) => {
    fake.options = options;
    return { auth: { getUser: fake.getUser } };
  },
}));
import { proxy } from "../../proxy";
afterEach(() => {
  vi.unstubAllEnvs();
  fake.getUser.mockReset();
});
it("allows pages through without a session while refreshing auth", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fake");
  vi.stubEnv("NEXT_PUBLIC_MOCK", "0");
  fake.getUser.mockResolvedValue({ data: { user: null }, error: null });
  const r = await proxy(new NextRequest("http://localhost:3102/"));
  expect(r.headers.get("location")).toBeNull();
  expect(r.headers.get("x-middleware-next")).toBe("1");
  expect(fake.getUser).toHaveBeenCalledOnce();
});
it("allows pages through without configured Supabase", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  const r = await proxy(new NextRequest("http://localhost:3102/reports"));
  expect(r.headers.get("location")).toBeNull();
});
