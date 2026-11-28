import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ requireShop: vi.fn() }));
vi.mock("./auth", async () => {
  const { HttpError } = await import("./http");
  return {
    requireShop: async () => {
      const ctx = await fake.requireShop();
      if (!ctx) throw new HttpError(401, "Vui lòng đăng nhập");
      return ctx;
    },
  };
});
import { POST as createEntry } from "@/app/api/entries/route";
import { POST as voidEntry } from "@/app/api/entries/[id]/void/route";

beforeEach(() => fake.requireShop.mockReset());
it("rejects unauthenticated writes without touching storage", async () => {
  const res = await createEntry(
    new Request("http://test/api/entries", { method: "POST", body: "{}" }),
  );
  expect(res.status).toBe(401);
});
it("validates amount before writing to storage", async () => {
  const from = vi.fn();
  fake.requireShop.mockResolvedValue({
    shop: { id: "s" },
    userId: "u",
    supabase: { from },
  });
  expect(
    (
      await createEntry(
        new Request("http://test/api/entries", {
          method: "POST",
          body: JSON.stringify({
            customerId: "10000000-0000-4000-8000-000000000001",
            kind: "credit",
            amount: 1.5,
          }),
        }),
      )
    ).status,
  ).toBe(400);
  expect(from).not.toHaveBeenCalled();
});
it("delegates void and replacement as one scoped atomic RPC", async () => {
  const row = {
    id: "10000000-0000-4000-8000-000000000001",
    customer_id: "c",
    amount: "1",
    kind: "credit",
    source: "manual",
    occurred_at: "2026-11-28T00:00:00Z",
    voided_at: "2026-11-28T00:00:01Z",
    void_reason: "Sai",
  };
  const query = {
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: row, error: null }),
  };
  const rpc = vi
    .fn()
    .mockResolvedValue({
      data: { voided: row, replacement: null },
      error: null,
    });
  fake.requireShop.mockResolvedValue({
    shop: { id: "s" },
    supabase: { from: () => ({ select: () => query }), rpc },
  });
  const res = await voidEntry(
    new Request("http://test", {
      method: "POST",
      body: JSON.stringify({ reason: "Sai" }),
    }),
    { params: Promise.resolve({ id: row.id }) },
  );
  expect(res.status).toBe(200);
  expect(query.eq).toHaveBeenCalledWith("shop_id", "s");
  expect(rpc).toHaveBeenCalledWith("void_entry", {
    entry_id: row.id,
    reason: "Sai",
    replacement: null,
  });
});
