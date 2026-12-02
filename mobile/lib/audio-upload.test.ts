import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { audioForm, MAX_AUDIO_BYTES } from "./audio-upload";
const file = vi.hoisted(() => vi.fn());
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("expo-file-system", () => ({ File: file }));
const fetcher = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetcher);
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());
it.each([
  ["audio/mp4", "voice.mp4"],
  ["audio/webm;codecs=opus", "voice.webm"],
])(
  "uploads %s blobs with their real MIME and filename, without FileSystem",
  async (type, name) => {
    fetcher.mockResolvedValue(new Response(new Blob(["audio"], { type })));
    const form = await audioForm("blob:recording");
    const value = form.get("audio") as File;
    expect(value.name).toBe(name);
    expect(value.type).toBe(type);
    expect(await value.text()).toBe("audio");
    expect(file).not.toHaveBeenCalled();
  },
);
it("rejects failed fetches, empty, oversized and unsupported recordings", async () => {
  for (const response of [
    new Response("", { status: 404 }),
    new Response(new Blob([], { type: "audio/mp4" })),
    new Response(
      new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)], { type: "audio/mp4" }),
    ),
    new Response(new Blob(["audio"], { type: "audio/unknown" })),
  ]) {
    fetcher.mockResolvedValue(response);
    await expect(audioForm("blob:bad")).rejects.toThrow();
  }
  expect(file).not.toHaveBeenCalled();
});
