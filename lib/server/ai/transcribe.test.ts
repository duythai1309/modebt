import { expect, it, vi } from "vitest";
import { transcribe } from "./transcribe";
it("uses Vietnamese transcription and returns text", async () => {
  const create = vi.fn().mockResolvedValue({ text: "Tiệm bánh trả 50 nghìn" });
  expect(
    await transcribe(new File(["audio"], "voice.m4a", { type: "audio/mp4" }), {
      create,
      model: "fake",
    }),
  ).toEqual({ text: "Tiệm bánh trả 50 nghìn" });
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({ language: "vi", model: "fake" }),
  );
});
it("rejects missing, oversized and unsupported audio before calling AI", async () => {
  const create = vi.fn();
  for (const file of [
    null,
    new File(["x"], "x.txt", { type: "text/plain" }),
    new File([new Uint8Array(4 * 1024 * 1024 + 1)], "x.wav", {
      type: "audio/wav",
    }),
  ]) {
    await expect(
      transcribe(file, { create, model: "fake" }),
    ).rejects.toMatchObject({
      status: file?.size && file.size > 4 * 1024 * 1024 ? 413 : 400,
    });
  }
  expect(create).not.toHaveBeenCalled();
});
it("reports missing configuration and upstream failures safely", async () => {
  const file = new File(["audio"], "voice.wav", { type: "audio/wav" });
  await expect(transcribe(file, null)).rejects.toMatchObject({ status: 503 });
  await expect(
    transcribe(file, {
      model: "fake",
      create: vi.fn().mockRejectedValue(new Error("secret")),
    }),
  ).rejects.toMatchObject({ status: 502 });
});

it.each([
  ["voice.mp4", "audio/mp4", "audio/mp4"],
  ["voice.m4a", "audio/mp4; codecs=mp4a.40.2", "audio/mp4"],
  ["voice.webm", "audio/webm;codecs=opus", "audio/webm"],
])(
  "accepts browser audio %s and normalizes MIME",
  async (name, type, expected) => {
    const create = vi.fn().mockResolvedValue({ text: "Ghi 50 nghìn" });
    await transcribe(new File(["audio"], name, { type }), {
      create,
      model: "fake",
    });
    const sent = create.mock.calls[0][0].file as File;
    expect(sent.type).toBe(expected);
    expect(sent.name).toBe(name);
    expect(await sent.text()).toBe("audio");
  },
);
