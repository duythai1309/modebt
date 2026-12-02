import { expect, it } from "vitest";
import { UpdateCapital } from "@/lib/contracts";
import {
  CAPITAL_LABEL,
  capitalSources,
  capitalSummary,
  parseCapitalInput,
} from "./capital";

it("một số vốn thành đúng 1 nguồn owner hợp lệ với API hiện có", () => {
  const sources = capitalSources(50_000_000);
  expect(sources).toEqual([
    {
      kind: "owner",
      label: CAPITAL_LABEL,
      amount: 50_000_000,
      monthlyRate: null,
      dueDate: null,
      note: null,
    },
  ]);
  expect(UpdateCapital.safeParse({ sources }).success).toBe(true);
});

it("0đ xoá hết nguồn vốn", () => {
  expect(capitalSources(0)).toEqual([]);
  expect(UpdateCapital.safeParse({ sources: [] }).success).toBe(true);
});

it("đọc ô nhập có dấu chấm, ô trống và số quá lớn", () => {
  expect(parseCapitalInput("50.000.000")).toEqual({ amount: 50_000_000 });
  expect(parseCapitalInput("")).toEqual({ amount: 0 });
  expect(parseCapitalInput("20.000.000.000")).toEqual({
    error: "Số tiền tối đa 10 tỷ",
  });
});

it("tổng vốn do code tính từ 1 nguồn (get_capital đọc cùng số)", () => {
  const summary = capitalSummary(
    capitalSources(50_000_000).map((s, i) => ({
      ...s,
      id: "id-" + i,
      updatedAt: "2026-12-02T00:00:00Z",
    })),
    {
      cash: 0,
      bank: 0,
      totalPayable: 0,
      totalOutstanding: 0,
      dueWithin7Days: 0,
      collectWithin7Days: 0,
    },
    "2026-12-02",
  );
  expect(summary.totalCapital).toBe(50_000_000);
  expect(summary.borrowed).toBe(0);
  expect(summary.monthlyInterest).toBe(0);
});
