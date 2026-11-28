import { expect, it } from "vitest";
import { payableAlert } from "./payable-reminders";
it("chỉ nhắc chủ sổ đã bật trước hạn 2 ngày và khi quá hạn", () => {
  const now = new Date("2026-11-28T10:00:00+07:00");
  expect(payableAlert("2026-12-01", true, now)).toBe(false);
  expect(payableAlert("2026-11-30", true, now)).toBe(true);
  expect(payableAlert("2026-11-27", true, now)).toBe(true);
  expect(payableAlert("2026-11-30", false, now)).toBe(false);
});
