import { beforeEach, it, expect, vi } from "vitest";
import { HttpError } from "../http";
const fake = vi.hoisted(() => ({ auth: vi.fn(), image: vi.fn() }));
vi.mock("../auth", () => ({ requireShop: fake.auth }));
vi.mock("./agent-image", () => ({ agentImage: fake.image }));
import { POST } from "@/app/api/ai/agent/image/route";
beforeEach(() => {
  vi.clearAllMocks();
  fake.auth.mockResolvedValue({ userId: "u", shop: { id: "s" } });
  fake.image.mockResolvedValue({
    reply: "Đọc ảnh",
    cards: [],
    actions: [],
    toolsUsed: [],
    suggestions: [],
    usedAi: true,
  });
});
it("authenticates before buffering any image", async () => {
  fake.auth.mockRejectedValue(new HttpError(401));
  expect(
    (await POST(new Request("http://test", { method: "POST" }))).status,
  ).toBe(401);
  expect(fake.image).not.toHaveBeenCalled();
});
it("validates multipart text and passes the image under the authenticated shop", async () => {
  const form = new FormData();
  form.set("image", new File(["x"], "invoice.jpg", { type: "image/jpeg" }));
  form.set("text", "nhập hóa đơn này hạn 15 ngày");
  expect(
    (await POST(new Request("http://test", { method: "POST", body: form })))
      .status,
  ).toBe(200);
  expect(fake.image).toHaveBeenCalledWith(
    expect.any(File),
    "nhập hóa đơn này hạn 15 ngày",
    expect.objectContaining({ shop: { id: "s" } }),
  );
});
it("rejects oversized content before invoking vision", async () => {
  expect(
    (
      await POST(
        new Request("http://test", {
          method: "POST",
          headers: { "content-length": String(9 * 1024 * 1024) },
        }),
      )
    ).status,
  ).toBe(413);
  expect(fake.image).not.toHaveBeenCalled();
});
