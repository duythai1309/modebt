import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
const css = readFileSync("app/globals.css", "utf8");
const color = (name: string) =>
  [...css.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`, "g"))].at(
    -1,
  )![1];
function lum(hex: string) {
  return [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
}
function ratio(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((a, b) => a - b);
  return (y + 0.05) / (x + 0.05);
}
it("SME: chữ trên sidebar, thẻ tổng, chip và số cần trả đạt AA", () => {
  for (const [fg, bg] of [
    ["#ffffff", color("sidebar")],
    ["#ffffff", "#68043F"],
    ["#502E18", "#F6EBDF"],
    [color("brand"), color("brand-tint")],
    [color("muted"), "#F4EDF1"],
    [color("debt"), "#ffffff"],
    [color("payable"), "#ffffff"],
    [color("paid"), "#ffffff"],
    ["#ffffff", "#0068FF"],
  ])
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
});

it("NCC: tiền phải trả xanh dương đạt AA trên nền trắng, nền nhạt và ô quá hạn", () => {
  const money = readFileSync("components/sme/money.css", "utf8");
  const tokens = Object.fromEntries(
    [...money.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
  );
  const resolve = (key: string): string => {
    const value = tokens[key];
    const ref = value.match(/^var\(--([\w-]+)\)$/);
    return ref ? resolve(ref[1]) : value;
  };
  expect(resolve("money-payable")).toBe("#1d4ed8");
  for (const [fg, bg] of [
    [resolve("money-payable"), "#ffffff"],
    [resolve("money-payable"), resolve("money-payable-soft")],
    [resolve("money-payable"), resolve("money-od-soft")],
    [resolve("money-payable-strong"), resolve("money-payable-soft")],
    [resolve("money-od"), resolve("money-od-soft")],
  ]) expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
});

it("Khách hàng và nhà cung cấp: chữ phụ đọc rõ trên nền thẻ, bộ lọc và dòng đang chọn", () => {
  const party = readFileSync("components/sme/party.css", "utf8");
  const muted = party.match(/--pb-muted:\s*(#[0-9a-fA-F]{6})/)![1];
  for (const background of ["#ffffff", "#f6f2f4", "#faf7f9", "#fbeef5", "#e8effd"])
    expect(ratio(muted, background)).toBeGreaterThanOrEqual(4.5);
});
