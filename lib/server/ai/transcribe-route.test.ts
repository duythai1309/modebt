import { beforeEach, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({
  auth: vi.fn(),
  transcribe: vi.fn(),
  limit: vi.fn(),
}));
vi.mock("../auth", () => ({ requireShop: fake.auth }));
vi.mock("./transcribe", () => ({ transcribe: fake.transcribe }));
vi.mock("../rate-limit", () => ({ limitTranscription: fake.limit }));
import { POST } from "@/app/api/ai/transcribe/route";
import { HttpError } from "../http";
beforeEach(() => {
  vi.clearAllMocks();
  const q = {
    select: () => q,
    eq: () => q,
    is: () => q,
    order: () => q,
    limit: async () => ({ data: [{ name: "Tiệm bánh" }], error: null }),
  };
  fake.auth.mockResolvedValue({
    userId: "owner",
    shop: { id: "shop" },
    supabase: { from: () => q },
  });
  fake.transcribe.mockResolvedValue({ text: "Ghi sổ" });
});
it("requires login before reading audio", async () => {
  fake.auth.mockRejectedValue(new HttpError(401));
  expect(
    (
      await POST(
        new Request("http://localhost/api/ai/transcribe", { method: "POST" }),
      )
    ).status,
  ).toBe(401);
  expect(fake.transcribe).not.toHaveBeenCalled();
});
it("passes multipart audio to transcription after limiting the verified user", async () => {
  const form = new FormData();
  form.set("audio", new File(["voice"], "voice.m4a", { type: "audio/mp4" }));
  const r = await POST(
    new Request("http://localhost/api/ai/transcribe", {
      method: "POST",
      body: form,
    }),
  );
  expect(await r.json()).toEqual({ text: "Ghi sổ" });
  expect(fake.limit).toHaveBeenCalledWith("owner");
  expect(fake.transcribe).toHaveBeenCalledWith(expect.any(File), undefined, [
    "Tiệm bánh",
  ]);
});
it("rejects malformed multipart requests", async () => {
  expect(
    (
      await POST(
        new Request("http://localhost/api/ai/transcribe", {
          method: "POST",
          body: "broken",
        }),
      )
    ).status,
  ).toBe(400);
});
