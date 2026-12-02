import { expect, it } from "vitest";
import { vnNumberWords } from "./vn-number-words";
const cases: [string, number | null][] = [
  ["không", 0],
  ["một", 1],
  ["hai", 2],
  ["ba", 3],
  ["bốn", 4],
  ["năm", 5],
  ["sáu", 6],
  ["bảy", 7],
  ["tám", 8],
  ["chín", 9],
  ["mười", 10],
  ["mười một", 11],
  ["mười lăm", 15],
  ["hai mươi mốt", 21],
  ["hai mươi tư", 24],
  ["ba mươi lăm", 35],
  ["một trăm", 100],
  ["một trăm linh năm", 105],
  ["một trăm lẻ tư", 104],
  ["một nghìn", 1000],
  ["hai ngàn chẵn", 2000],
  ["một triệu", 1000000],
  ["một tỷ", 1000000000],
  ["hai tỉ ba triệu", 2003000000],
  ["một nghìn không trăm linh một", 1001],
  ["năm mươi nghìn", 50000],
  ["năm chục", 50],
  ["một triệu rưỡi", 1500000],
  [
    "Năm trăm mười sáu triệu, chín trăm tám mươi sáu nghìn, bảy trăm tám mươi chín đồng",
    516986789,
  ],
  ["chữ mờ", null],
  ["", null],
  ["triệu", null],
  ["một triệu hai triệu", null],
];
it.each(cases)("reads %s", (text, value) =>
  expect(vnNumberWords(text)).toBe(value),
);

it("accepts the decorative end mark convention used on Vietnamese invoices", () => {
  expect(vnNumberWords("năm mươi nghìn đồng./.")).toBe(50000);
  expect(vnNumberWords("một triệu đồng /")).toBe(1000000);
});
