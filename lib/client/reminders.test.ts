import { expect, it } from "vitest";
import {
  parseLastReminder,
  within24Hours,
  lastReminderLabel,
} from "./reminders";
const now = Date.parse("2026-11-28T10:00:00+07:00");
it("nhắc lại chỉ cần xác nhận trong đúng 24 giờ", () => {
  expect(
    within24Hours(
      { createdAt: new Date(now - 86399999).toISOString(), channel: "copy" },
      now,
    ),
  ).toBe(true);
  expect(
    within24Hours(
      { createdAt: new Date(now - 86400000).toISOString(), channel: "copy" },
      now,
    ),
  ).toBe(false);
  expect(within24Hours(null, now)).toBe(false);
});
it("bỏ qua localStorage sai định dạng và hiện kênh bằng tiếng Việt", () => {
  expect(parseLastReminder("{broken")).toBeNull();
  expect(parseLastReminder('{"createdAt":"bad","channel":"zalo"}')).toBeNull();
  expect(
    lastReminderLabel(
      {
        createdAt: new Date(now - 3 * 86400000).toISOString(),
        channel: "zalo",
      },
      now,
    ),
  ).toBe("Đã nhắc 3 ngày trước qua Zalo");
});
