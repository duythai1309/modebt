import { expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ createAdminClient: vi.fn() }));
vi.mock("./supabase", () => fake);
import { GET } from "@/app/api/statement/[token]/route";
it("returns opaque no-store/noindex 404 before touching storage for invalid tokens", async () => {
  const res = await GET(new Request("http://test"), {
    params: Promise.resolve({ token: "bad" }),
  });
  expect(res.status).toBe(404);
  expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  expect(fake.createAdminClient).not.toHaveBeenCalled();
});
it("returns the same 404 for revoked/missing links", async () => {
  const q = {
    eq: vi.fn().mockReturnThis(),
    is: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
  fake.createAdminClient.mockReturnValue({ from: () => ({ select: () => q }) });
  const res = await GET(new Request("http://test"), {
    params: Promise.resolve({ token: "a".repeat(24) }),
  });
  expect(res.status).toBe(404);
  expect(q.is).toHaveBeenCalledWith("revoked_at", null);
  expect(await res.json()).toEqual({ error: "Link không còn hiệu lực" });
});
