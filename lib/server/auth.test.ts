import { expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn() }));
vi.mock("./supabase", () => ({ createClient: async () => ({ auth: { getUser: fake.getUser }, from: fake.from }) }));
import { requireShop } from "./auth";
it("rejects invalid sessions before accessing shop data", async () => {
  fake.getUser.mockResolvedValue({ data: { user: null }, error: { message: "invalid token" } });
  await expect(requireShop()).rejects.toMatchObject({ status: 401 });
  expect(fake.from).not.toHaveBeenCalled();
});
it("loads the verified user's own shop", async () => {
  fake.getUser.mockResolvedValue({ data: { user: { id: "owner" } }, error: null });
  const eq = vi.fn().mockReturnValue({ maybeSingle: async () => ({ data: { id: "shop", name: "Tiệm", bank_bin: null, bank_account: null, bank_account_name: null }, error: null }) });
  fake.from.mockReturnValue({ select: () => ({ eq }) });
  expect(await requireShop()).toMatchObject({ userId: "owner", shop: { id: "shop" } });
  expect(eq).toHaveBeenCalledWith("owner_id", "owner");
});
