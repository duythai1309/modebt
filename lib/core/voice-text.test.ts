import { it, expect } from "vitest";
import { spokenAmount, correctVoiceNames } from "./voice-text";
it.each([
  ["Tuấn mua chịu năm mươi nghìn", 50000],
  ["Tuấn mua chịu năm chục", 50000],
  ["nhập một triệu rưỡi", 1500000],
])("reads %s", (s, n) => expect(spokenAmount(s)).toBe(n));
it("corrects registry names without rewriting spoken amounts", () =>
  expect(
    correctVoiceNames("Quan com Binh Dan trả năm mươi nghìn", [
      "Quán cơm Bình Dân",
    ]),
  ).toBe("Quán cơm Bình Dân trả năm mươi nghìn"));
it("interprets a numeric million and a half", () =>
  expect(spokenAmount("nhập 1 triệu rưỡi")).toBe(1500000));
it("corrects one-character name errors only when uniquely matched", () => {
  expect(
    correctVoiceNames("Quán cơm Bìn Dân trả năm mươi nghìn", [
      "Quán cơm Bình Dân",
    ]),
  ).toBe("Quán cơm Bình Dân trả năm mươi nghìn");
  expect(correctVoiceNames("Anh Tan trả", ["Anh Tân", "Anh Tâm"])).toBe(
    "Anh Tân trả",
  );
});
