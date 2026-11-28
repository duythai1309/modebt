import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
const css = readFileSync("app/globals.css", "utf8");
const color = (name: string) =>
  [...css.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`, "g"))].at(
    -1,
  )![1];
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function ratio(a: number[], b: number[]) {
  const l = (c: number[]) =>
    c
      .map((v) => v / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const x = [l(a), l(b)].sort((a, b) => a - b);
  return (x[1] + 0.05) / (x[0] + 0.05);
}
it("chữ gradient, chip và tiền có độ tương phản AA ≥ 4.5:1", () => {
  const gradient = [
    ...css.matchAll(
      /--gradient:\s*linear-gradient\(\s*135deg,\s*(#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\)/g,
    ),
  ].at(-1)!;
  const a = rgb(gradient[1]),
    b = rgb(gradient[2]);
  for (let i = 0; i <= 20; i++)
    expect(
      ratio(
        rgb(color("hero-text")),
        a.map((v, j) => v + ((b[j] - v) * i) / 20),
      ),
    ).toBeGreaterThanOrEqual(4.5);
  for (const [fg, bg] of [
    [color("brand"), color("brand-tint")],
    [color("muted"), "#eaeaef"],
    [color("debt"), "#ffffff"],
    ["#ffffff", "#12823e"],
    ["#ffffff", "#0068ff"],
    ["#815400", "#fff4d8"],
    ["#b62b1c", "#fff0ed"],
  ])
    expect(ratio(rgb(fg), rgb(bg))).toBeGreaterThanOrEqual(4.5);
});
