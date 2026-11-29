import { describe, it, expect } from "vitest";
import { amount, formatVnd, day, today, dueFromText, addDays } from "./format";
describe("Vietnamese integer money and dates", () => {
  it("reads shorthand, grouped digits and words", () => {
    expect(amount("85k")).toBe(85000);
    expect(amount("1.200.000")).toBe(1200000);
    expect(amount("bảy mươi nghìn")).toBe(70000);
    expect(amount("")).toBe(0);
    expect(amount("-50000")).toBe(0);
    expect(amount("một triệu hai trăm năm mươi nghìn")).toBe(1250000);
    expect(amount("500")).toBe(500);
    expect(formatVnd(2650000)).toBe("2.650.000đ");
  });
  it("uses the Vietnam calendar across UTC midnight and year boundaries", () => {
    const now = new Date("2026-12-31T18:00:00Z");
    expect(today(now)).toBe("2027-01-01");
    expect(addDays(15, now)).toBe("2027-01-16");
    expect(dueFromText("Nhập hàng hẹn 15 ngày", now)).toBe("2027-01-16");
    expect(day("2026-12-02")).toBe("02/12");
    expect(dueFromText("Không có hạn")).toBeNull();
  });
});

it("does not silently turn invalid financial inputs into zero", async () => {
  const { vndInput } = await import("./format");
  expect(vndInput("0")).toBe(0);
  expect(vndInput("1.800.000")).toBe(1800000);
  for (const s of ["", "-100", "abc", "10000000001", "1000.5"])
    expect(() => vndInput(s)).toThrow("không âm");
});
