import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ finance: vi.fn(), limit: vi.fn() }));
vi.mock("../finance", () => ({ finance: fake.finance }));
vi.mock("../rate-limit", () => ({ createRateLimit: () => fake.limit }));
import { POST } from "@/app/api/ai/chat/route";
import { HttpError } from "../http";
beforeEach(() => {
  vi.clearAllMocks();
});
it("requires authentication for chat", async () => {
  fake.finance.mockRejectedValue(new HttpError(401, "Vui lòng đăng nhập"));
  expect(
    (
      await POST(
        new Request("http://local/api/ai/chat", {
          method: "POST",
          body: '{"messages":[]}',
        }),
      )
    ).status,
  ).toBe(401);
});
it("rejects assistant-last messages before loading context", async () => {
  fake.finance.mockResolvedValue({ ctx: { userId: "owner" } });
  const response = await POST(
    new Request("http://local/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: [{ role: "assistant", content: "Hello" }],
      }),
    }),
  );
  expect(response.status).toBe(400);
  expect(fake.limit).toHaveBeenCalledWith("owner");
});
it("rejects more than 20 messages and enforces per-user limits", async () => {
  fake.finance.mockResolvedValue({ ctx: { userId: "owner" } });
  const request = () =>
    new Request("http://local/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: Array.from({ length: 21 }, () => ({
          role: "user",
          content: "Xin chào",
        })),
      }),
    });
  expect((await POST(request())).status).toBe(400);
  fake.limit.mockImplementation(() => {
    throw new HttpError(429);
  });
  expect((await POST(request())).status).toBe(429);
});
