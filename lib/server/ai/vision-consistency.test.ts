import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  solveDigitConfusions,
  voteCells,
  readDigits,
  type MoneyDoc,
} from "./vision-consistency";
const real = JSON.parse(
  readFileSync("eval/data/ocr/real-vat-handwritten-01.json", "utf8"),
).expect;
const f = (value: number | string | null) => ({ value, confidence: 0.9 });
function invoice(): MoneyDoc {
  return {
    ...Object.fromEntries(
      [
        "subtotal",
        "nonTaxable",
        "vatRate",
        "vatAmount",
        "total",
        "totalInWords",
      ].map((k) => [k, f(real[k])]),
    ),
    items: real.items.map((i: object) => ({ ...i, confidence: 0.9 })),
  } as MoneyDoc;
}
it("compares independent cells without hiding contradictions", () => {
  const d = invoice(),
    before = d.vatAmount.value;
  const warnings = voteCells(
    d,
    new Map([["vatAmount", ["36.285.569", "36.285.569"]]]),
  );
  expect(d.vatAmount.value).toBe(36285569);
  expect(d.vatAmount.confidence).toBeLessThanOrEqual(0.4);
  expect(warnings.join(" ")).toContain("36.285.269đ hoặc 36.285.569đ");
  expect(before).toBe(real.vatAmount);
});
it("does not invent a number when the enlarged crop is illegible", () => {
  const d = invoice();
  voteCells(d, new Map([["total", null]]));
  expect(d.total.value).toBe(real.total);
  expect(d.total.confidence).toBe(0.4);
});
it("repairs a single real-invoice tax glyph only for a unique solution", () => {
  const d = invoice();
  d.vatAmount.value = 36286269;
  expect(solveDigitConfusions(d).length).toBeGreaterThan(0);
  expect(d.vatAmount.value).toBe(real.vatAmount);
});
it("repairs two printed glyphs in the real invoice without changing the words", () => {
  const d = invoice();
  d.vatAmount.value = 36286269;
  d.total.value = 516936789;
  expect(solveDigitConfusions(d).length).toBe(2);
  expect(d.total.value).toBe(real.total);
});
it("preserves already-consistent misreads and rejects multiple possible repairs", () => {
  const d = invoice();
  expect(solveDigitConfusions(d)).toEqual([]);
  const ambiguous = {
    ...invoice(),
    items: [{ ...invoice().items[0], amount: 168 }],
    subtotal: f(168),
    nonTaxable: f(0),
    vatRate: f(0),
    vatAmount: f(0),
    total: f(163),
    totalInWords: f("một trăm sáu mươi ba đồng"),
  } as MoneyDoc;
  const before = structuredClone(ambiguous);
  expect(solveDigitConfusions(ambiguous)).toEqual([]);
  expect(ambiguous).toEqual(before);
});
it("does not repair missing checks or more than two digit errors", () => {
  const d = invoice();
  d.totalInWords.value = null;
  expect(solveDigitConfusions(d)).toEqual([]);
  const broken = invoice();
  broken.subtotal.value = 1;
  broken.total.value = 2;
  broken.vatAmount.value = 3;
  expect(solveDigitConfusions(broken)).toEqual([]);
});
it("parses only digit transcriptions", () => {
  expect(readDigits(" 36.285.269 đ ")).toBe(36285269);
  expect(readDigits("không rõ")).toBeNull();
  expect(readDigits("12 triệu")).toBeNull();
});

it("repairs the numeric interpretation of the written words only when uniquely determined", () => {
  const d = invoice();
  d.totalInWords.value =
    "năm trăm mười sáu triệu chín trăm ba mươi sáu nghìn bảy trăm tám mươi chín đồng";
  const fixes = solveDigitConfusions(d);
  expect(fixes).toHaveLength(1);
  expect(fixes[0]).toContain("bằng chữ");
  expect(d.totalInWords.value).toContain("tám mươi sáu nghìn");
  expect(d.totalInWords.confidence).toBeLessThanOrEqual(0.4);
});
