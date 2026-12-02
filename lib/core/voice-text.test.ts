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

import { digitizeVi } from "./voice-text";
import { describe as d2, expect as e2, it as i2 } from "vitest";
d2("digitizeVi", () => {
  i2.each([
    [
      "Quán cà phê Góc Phố mua chịu một triệu rưỡi.",
      "Quán cà phê Góc Phố mua chịu 1.500.000",
    ],
    [
      "Nhập hai thùng nước của Đại lý Thành Công sáu trăm nghìn, hạn mười lăm ngày.",
      "Nhập 2 thùng nước của Đại lý Thành Công 600.000, hạn 15 ngày",
    ],
    [
      "Trả nhà cung cấp Gạo Đồng Xanh hai triệu đồng.",
      "Trả nhà cung cấp Gạo Đồng Xanh 2.000.000 đồng",
    ],
    ["Thêm khách Anh Hưng.", "Thêm khách Anh Hưng"],
    ["Anh Nam năm trăm nghìn", "Anh Nam 500.000"],
    ["Chị Ba mua chịu năm chục", "Chị Ba mua chịu 50.000"],
    [
      "hẹn trả hai trăm năm mươi nghìn cuối tháng",
      "hẹn trả 250.000 cuối tháng",
    ],
    ["Anh Tuấn mua chịu 50 nghìn", "Anh Tuấn mua chịu 50 nghìn"],
  ])("%s", (input, want) => e2(digitizeVi(input)).toBe(want));
});

it("snaps long ledger names misheard by STT, but never a different short name (eval voice-hard)", async () => {
  const { correctVoiceNames } = await import("./voice-text");
  const names = ["Quán cơm Bình Dân", "Gạo Đồng Xanh", "Nhà phân phối mì Sao Mai", "Đại lý nước giải khát Thành Công"];
  expect(correctVoiceNames("nhập của nhà phân phối mì sau này", names)).toBe("nhập của Nhà phân phối mì Sao Mai");
  expect(correctVoiceNames("nhập của đại lý lốp giải khát thành công", names)).toBe("nhập của Đại lý nước giải khát Thành Công");
  expect(correctVoiceNames("Quán cơm Bình Minh mua chịu 50k", names)).toBe("Quán cơm Bình Minh mua chịu 50k");
});

it("cleans real gpt-transcribe number slips but leaves phone numbers alone (eval voice-hard, API run)", async () => {
  const { sttNumbers, correctVoiceNames } = await import("./voice-text");
  expect(sttNumbers("500, à 06 trăm nghìn")).toBe("500, à 600 nghìn");
  expect(sttNumbers("500, à 0600 nghìn")).toBe("500, à 600 nghìn");
  expect(sttNumbers("trả bài chục nghìn nhé")).toBe("trả bảy chục nghìn nhé");
  expect(sttNumbers("gọi 0912345678 cho chị Lan")).toBe("gọi 0912345678 cho chị Lan");
  expect(correctVoiceNames("Nhập vào nồng xanh 600 nghìn", ["Gạo Đồng Xanh", "Quán cơm Bình Dân"])).toBe("Nhập Gạo Đồng Xanh 600 nghìn");
  expect(correctVoiceNames("Quán cơm Bình Minh mua chịu", ["Quán cơm Bình Dân"])).toBe("Quán cơm Bình Minh mua chịu");
});
