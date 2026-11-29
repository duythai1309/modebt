import { it, expect, vi } from "vitest";
import { shareReminder } from "./reminders";
function services() {
  return {
    copy: vi.fn().mockResolvedValue(true),
    share: vi.fn().mockResolvedValue(true),
    remember: vi.fn().mockResolvedValue(undefined),
    log: vi.fn().mockResolvedValue({ ok: true }),
  };
}
it("logs only after a completed share and preserves requested channel semantics", async () => {
  const s = services();
  expect(await shareReminder("zalo", s)).toEqual({
    completed: true,
    logged: true,
  });
  expect(s.copy).not.toHaveBeenCalled();
  expect(s.log).toHaveBeenCalledTimes(1);
  expect(s.remember.mock.invocationCallOrder[0]).toBeLessThan(
    s.log.mock.invocationCallOrder[0],
  );
});
it("dismissed share and failed clipboard do not write a reminder", async () => {
  const s = services();
  s.share.mockResolvedValue(false);
  expect(await shareReminder("sms", s)).toEqual({
    completed: false,
    logged: false,
  });
  expect(s.remember).not.toHaveBeenCalled();
  expect(s.log).not.toHaveBeenCalled();
  s.copy.mockRejectedValue(new Error("Clipboard denied"));
  await expect(shareReminder("copy", s)).rejects.toThrow("Clipboard denied");
  expect(s.log).not.toHaveBeenCalled();
});
it("does not repeat a completed share when logging fails", async () => {
  const s = services();
  s.log.mockRejectedValue(new Error("Offline"));
  expect(await shareReminder("copy", s)).toEqual({
    completed: true,
    logged: false,
  });
  expect(s.copy).toHaveBeenCalledTimes(1);
  expect(s.share).not.toHaveBeenCalled();
  expect(s.remember).toHaveBeenCalledTimes(1);
});
