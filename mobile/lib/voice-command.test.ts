import { expect, it, vi } from "vitest";
import { VoiceCommand, voiceLevel } from "./voice-command";
function fixture() {
  const deps = {
    begin: vi.fn().mockResolvedValue(true),
    finish: vi.fn().mockResolvedValue("file://audio.m4a"),
    transcribe: vi.fn().mockResolvedValue(" Quán cơm trả 70k "),
    discard: vi.fn(),
    release: vi.fn().mockResolvedValue(undefined),
  };
  return { deps, voice: new VoiceCommand(deps) };
}
it("only records on start; stop transcribes once and returns text, never sends to agent itself", async () => {
  const { deps, voice } = fixture();
  expect(deps.begin).not.toHaveBeenCalled();
  await Promise.all([voice.start(), voice.start()]);
  expect(deps.begin).toHaveBeenCalledOnce();
  expect(voice.getSnapshot()).toBe("listening");
  const [a, b] = await Promise.all([voice.stop(), voice.stop()]);
  expect(a).toBe("Quán cơm trả 70k");
  expect(b).toBe(a);
  expect(deps.transcribe).toHaveBeenCalledOnce();
  expect(deps.discard).toHaveBeenCalledWith("file://audio.m4a");
  expect(voice.getSnapshot()).toBe("idle");
  expect(await voice.stop()).toBe(a);
  expect(deps.transcribe).toHaveBeenCalledOnce();
});
it("permission failure becomes error and can be retried", async () => {
  const { deps, voice } = fixture();
  deps.begin.mockRejectedValueOnce(new Error("Chưa có quyền micrô"));
  await expect(voice.start()).rejects.toThrow("micrô");
  expect(voice.getSnapshot()).toBe("error");
  await voice.start();
  expect(voice.getSnapshot()).toBe("listening");
});
it("empty transcription and upload failures clean up audio and allow another recording", async () => {
  const { deps, voice } = fixture();
  deps.transcribe.mockResolvedValueOnce(" ");
  await voice.start();
  await expect(voice.stop()).rejects.toThrow("Chưa nghe rõ");
  expect(deps.discard).toHaveBeenCalledOnce();
  expect(voice.getSnapshot()).toBe("error");
  await voice.start();
  expect(await voice.stop()).toContain("Quán cơm");
});
it("closing during permission acquisition never publishes listening", async () => {
  const { deps, voice } = fixture();
  let finish!: (ok: boolean) => void;
  deps.begin.mockImplementationOnce(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  const task = voice.start();
  await vi.waitFor(() => expect(deps.begin).toHaveBeenCalled());
  voice.close();
  finish(false);
  await expect(task).rejects.toThrow("Đã hủy");
  expect(voice.getSnapshot()).not.toBe("listening");
  expect(deps.transcribe).not.toHaveBeenCalled();
});
it("background interruption stops/discards audio and requires an explicit restart", async () => {
  const { deps, voice } = fixture();
  await voice.start();
  voice.interrupt();
  await vi.waitFor(() => expect(deps.discard).toHaveBeenCalled());
  expect(voice.getSnapshot()).toBe("error");
  expect(deps.transcribe).not.toHaveBeenCalled();
  await voice.start();
  expect(voice.getSnapshot()).toBe("listening");
});
it("closing an upload aborts it and ignores a late text result", async () => {
  const { deps, voice } = fixture();
  let finish!: (text: string) => void;
  deps.transcribe.mockImplementationOnce(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  await voice.start();
  const task = voice.stop();
  await vi.waitFor(() => expect(deps.transcribe).toHaveBeenCalled());
  voice.close();
  finish("late");
  await expect(task).rejects.toThrow("Đã hủy");
  expect(deps.transcribe.mock.calls[0][1].aborted).toBe(true);
  expect(deps.discard).toHaveBeenCalledOnce();
});
it("level is bounded 0..1 and invalid metering is silent", () => {
  expect(voiceLevel(-80)).toBe(0);
  expect(voiceLevel(-30)).toBe(0.5);
  expect(voiceLevel(10)).toBe(1);
  expect(voiceLevel(undefined)).toBe(0);
  expect(voiceLevel(NaN)).toBe(0);
});
it("late cancelled upload never releases a newer recording", async () => {
  const { deps, voice } = fixture(); let finish!: (text: string) => void;
  deps.transcribe.mockImplementationOnce(() => new Promise(r => { finish = r; }));
  await voice.start(); const old = voice.stop(); await vi.waitFor(() => expect(deps.transcribe).toHaveBeenCalled());
  voice.interrupt(); await voice.start(); const releases = deps.release.mock.calls.length;
  finish("old text"); await expect(old).rejects.toThrow("Đã hủy");
  expect(voice.getSnapshot()).toBe("listening"); expect(deps.release).toHaveBeenCalledTimes(releases);
});
