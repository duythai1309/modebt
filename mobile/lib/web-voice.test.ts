import { expect, it } from "vitest";
import { webMicError, webVoiceLevel } from "./web-voice";
it("gives Safari and other browsers a Vietnamese permission recovery message", () => {
  expect(webMicError("iPhone Safari")).toContain("Safari chưa cho dùng micrô");
  expect(webMicError("Chrome Safari")).toContain(
    "Trình duyệt chưa cho dùng micrô",
  );
});
it("keeps the decorative web waveform moving within 0..1", () => {
  const levels = Array.from({ length: 50 }, (_, i) => webVoiceLevel(i));
  expect(new Set(levels).size).toBeGreaterThan(1);
  expect(Math.min(...levels)).toBeGreaterThan(0);
  expect(Math.max(...levels)).toBeLessThan(1);
});
