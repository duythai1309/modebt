import { describe, expect, it } from "vitest";
import {
  matchCustomer,
  normalizeVi,
  parseAmountVi,
  stripHonorific,
} from "./vi";

describe("normalizeVi", () => {
  it("strips diacritics and đ", () =>
    expect(normalizeVi("  Chị  Lan Đỗ ")).toBe("chi lan do"));
});

describe("stripHonorific", () => {
  it("removes leading kinship word", () =>
    expect(stripHonorific("chị Lan")).toBe("Lan"));
  it("keeps names without honorific", () =>
    expect(stripHonorific("Lan")).toBe("Lan"));
});

describe("matchCustomer", () => {
  const cs = [
    { id: "1", name: "Chị Lan" },
    { id: "2", name: "Lan Anh" },
    { id: "3", name: "Anh Tuấn" },
  ];
  it("prefers exact normalized match", () =>
    expect(matchCustomer("chi lan", cs)[0].id).toBe("1"));
  it("matches without honorific", () =>
    expect(matchCustomer("Tuấn", cs)[0].id).toBe("3"));
  it("returns [] for no overlap", () =>
    expect(matchCustomer("Hùng", cs)).toEqual([]));
});

describe("parseAmountVi", () => {
  it.each([
    ["85k", 85_000],
    ["nợ 85 nghìn", 85_000],
    ["85 ngàn", 85_000],
    ["1 triệu 2", 1_200_000],
    ["1tr2", 1_200_000],
    ["1,5 triệu", 1_500_000],
    ["2 triệu", 2_000_000],
    ["50.000", 50_000],
    ["50000đ", 50_000],
    ["trả 120k rồi", 120_000],
    ["2 triệu rưỡi", 2_500_000],
    ["4tr5 bánh kẹo", 4_500_000],
    ["1 tỷ hàng", 1_000_000_000],
    ["trăm rưỡi 150k", 150_000],
  ])("%s -> %d", (text, v) => expect(parseAmountVi(text)).toBe(v));
  it("returns null without an amount", () =>
    expect(parseAmountVi("chị Lan lấy mì")).toBeNull());
});

it("picks the first money mention rather than a later million amount", () => {
  expect(parseAmountVi("trả 85k trong tổng 1 triệu")).toBe(85000);
  expect(parseAmountVi("1 triệu 250")).toBe(1250000);
});
