import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { shareReminder } from "./share-reminder";
const m = vi.hoisted(() => ({
  platform: { OS: "web" },
  native: vi.fn(),
  copy: vi.fn(),
  alert: vi.fn(),
  assign: vi.fn(),
}));
vi.mock("react-native", () => ({
  Platform: m.platform,
  Share: { share: m.native },
}));
vi.mock("expo-clipboard", () => ({ setStringAsync: m.copy }));
beforeEach(() => {
  vi.clearAllMocks();
  m.platform.OS = "web";
  m.copy.mockResolvedValue(true);
  vi.stubGlobal("window", { alert: m.alert, location: { assign: m.assign } });
  vi.stubGlobal("navigator", {});
});
afterEach(() => vi.unstubAllGlobals());
const reminder = {
  message: "Anh/chị kiểm tra khoản 70.000đ giúp em nhé.",
  phone: "0901234567",
};
it("prefers navigator.share and does not copy on cancellation", async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { share });
  await shareReminder(reminder);
  expect(share).toHaveBeenCalledWith(
    expect.objectContaining({ text: reminder.message }),
  );
  share.mockRejectedValue(new DOMException("Cancelled", "AbortError"));
  await shareReminder(reminder);
  expect(m.copy).not.toHaveBeenCalled();
  expect(m.assign).not.toHaveBeenCalled();
});
it("copies and notifies when share is absent or unavailable", async () => {
  await shareReminder(reminder);
  expect(m.copy).toHaveBeenCalledWith(reminder.message);
  expect(m.alert).toHaveBeenCalledWith(expect.stringContaining("Đã sao chép"));
  vi.stubGlobal("navigator", {
    share: vi.fn().mockRejectedValue(new Error("Denied")),
  });
  await shareReminder(reminder);
  expect(m.copy).toHaveBeenCalledTimes(2);
});
it("opens SMS with escaped body if clipboard is unavailable; native retains Share", async () => {
  m.copy.mockResolvedValue(false);
  await shareReminder(reminder);
  expect(m.assign).toHaveBeenCalledWith(
    `sms:0901234567?body=${encodeURIComponent(reminder.message)}`,
  );
  m.platform.OS = "ios";
  await shareReminder(reminder);
  expect(m.native).toHaveBeenCalledWith(
    expect.objectContaining({ message: reminder.message }),
  );
});
