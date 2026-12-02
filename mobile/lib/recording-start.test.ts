import { beforeEach, expect, it, vi } from "vitest";
import { beginRecording } from "./recording-start";
const device = vi.hoisted(() => ({
  currentState: "active",
  listeners: new Set<(s: string) => void>(),
  permission: vi.fn(),
  mode: vi.fn(),
}));
vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  AppState: {
    get currentState() {
      return device.currentState;
    },
    addEventListener: (_: string, fn: (s: string) => void) => {
      device.listeners.add(fn);
      return { remove: () => device.listeners.delete(fn) };
    },
  },
}));
vi.mock("expo-audio", () => ({
  AudioModule: { requestRecordingPermissionsAsync: device.permission },
  setAudioModeAsync: device.mode,
}));
function state(value: string) {
  device.currentState = value;
  device.listeners.forEach((fn) => fn(value));
}
function recorder() {
  return {
    prepareToRecordAsync: vi.fn().mockResolvedValue(undefined),
    record: vi.fn(),
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  device.currentState = "active";
  device.listeners.clear();
  device.mode.mockResolvedValue(undefined);
});
it("first permission grant starts recording once as soon as iOS returns active", async () => {
  device.permission.mockImplementation(async () => {
    state("inactive");
    return { granted: true };
  });
  const r = recorder();
  const pending = beginRecording(r, new AbortController().signal);
  await vi.waitFor(() => expect(device.listeners.size).toBe(1));
  expect(r.record).not.toHaveBeenCalled();
  state("active");
  expect(await pending).toBe(true);
  expect(r.prepareToRecordAsync).toHaveBeenCalledOnce();
  expect(r.record).toHaveBeenCalledExactlyOnceWith({ forDuration: 60 });
  expect(device.listeners.size).toBe(0);
});
it("already granted permission starts immediately", async () => {
  device.permission.mockResolvedValue({ granted: true });
  const r = recorder();
  expect(await beginRecording(r, new AbortController().signal)).toBe(true);
  expect(r.record).toHaveBeenCalledOnce();
});
it("cancel while permission sheet is open never starts a stale recording", async () => {
  device.permission.mockImplementation(async () => {
    state("inactive");
    return { granted: true };
  });
  const r = recorder();
  const cancel = new AbortController();
  const pending = beginRecording(r, cancel.signal);
  await vi.waitFor(() => expect(device.listeners.size).toBe(1));
  cancel.abort();
  state("active");
  expect(await pending).toBe(false);
  expect(r.record).not.toHaveBeenCalled();
  expect(device.listeners.size).toBe(0);
});
it("denial keeps a Vietnamese error and does not prepare the recorder", async () => {
  device.permission.mockResolvedValue({ granted: false });
  const r = recorder();
  await expect(beginRecording(r, new AbortController().signal)).rejects.toThrow(
    "Chưa có quyền micrô",
  );
  expect(r.prepareToRecordAsync).not.toHaveBeenCalled();
});
it("cancel during prepare never records", async () => {
  device.permission.mockResolvedValue({ granted: true });
  const cancel = new AbortController();
  const r = recorder();
  r.prepareToRecordAsync.mockImplementation(async () => {
    cancel.abort();
  });
  expect(await beginRecording(r, cancel.signal)).toBe(false);
  expect(r.record).not.toHaveBeenCalled();
});
