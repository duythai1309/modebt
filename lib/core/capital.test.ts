import { describe, expect, it } from "vitest";
import type { CapitalSource } from "@/lib/contracts";
import { UpdateCapital } from "@/lib/contracts";
import { capitalSummary, sourceInterest, weekCoverSentence } from "./capital";

const src = (o: Partial<CapitalSource>): CapitalSource => ({
  id: "00000000-0000-4000-8000-0000000000" + String(Math.random()).slice(2, 4),
  kind: "owner",
  label: "Vốn",
  amount: 0,
  monthlyRate: null,
  dueDate: null,
  note: null,
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...o,
});
const ledger = {
  cash: 1_000_000,
  bank: 2_000_000,
  totalPayable: 4_000_000,
  totalOutstanding: 1_500_000,
  dueWithin7Days: 2_500_000,
  collectWithin7Days: 300_000,
};

describe("capitalSummary", () => {
  it("computes totals, owner share, interest, next due and ledger ratios", () => {
    const c = capitalSummary(
      [
        src({ kind: "owner", amount: 60_000_000 }),
        src({ id: "a", kind: "bank_loan", label: "Vay VCB", amount: 30_000_000, monthlyRate: 1.1, dueDate: "2027-03-01" }),
        src({ id: "b", kind: "family", label: "Chị Hai", amount: 10_000_000, dueDate: "2026-12-05", updatedAt: "2026-12-02T01:00:00.000Z" }),
        src({ id: "c", kind: "credit_line", label: "Thẻ", amount: 5_000_000, monthlyRate: 2.5, dueDate: "2026-11-30" }),
      ],
      ledger,
      "2026-12-02",
    );
    expect(c.totalCapital).toBe(105_000_000);
    expect(c.borrowed).toBe(45_000_000);
    expect(c.ownerShare).toBe(57.1);
    expect(c.monthlyInterest).toBe(330_000 + 125_000);
    // past due dates are ignored, earliest upcoming wins
    expect(c.nextDue).toEqual({ id: "b", label: "Chị Hai", dueDate: "2026-12-05", amount: 10_000_000, days: 3 });
    expect(c.cashOnHand).toBe(3_000_000);
    expect(c.payableCoverage).toBe(0.75);
    expect(c.workingCapital).toBe(500_000);
    expect(c.week).toEqual({ cashOnHand: 3_000_000, collect: 300_000, pay: 2_500_000, gap: 800_000 });
    expect(c.updatedAt).toBe("2026-12-02T01:00:00.000Z");
    expect(c.sentence).toBe("Tổng vốn 105.000.000đ, 57% tự có, lãi ước tính 455.000đ/tháng.");
  });
  it("handles the empty state and no payables", () => {
    const c = capitalSummary([], { ...ledger, totalPayable: 0, dueWithin7Days: 0 }, "2026-12-02");
    expect(c).toMatchObject({ totalCapital: 0, ownerShare: null, payableCoverage: null, nextDue: null, updatedAt: null });
    expect(c.sentence).toMatch(/^Chưa nhập nguồn vốn/);
    expect(weekCoverSentence(c)).toBe("7 ngày tới chưa có hạn trả nhà cung cấp.");
  });
  it("words the weekly cover answer from code-computed numbers", () => {
    const ok = capitalSummary([], ledger, "2026-12-02");
    expect(weekCoverSentence(ok)).toBe(
      "Tiền đang có 3.000.000đ cộng khách hẹn trả 300.000đ, cần trả 2.500.000đ trong 7 ngày tới — đủ, còn dư 800.000đ.",
    );
    const short = capitalSummary([], { ...ledger, cash: 0, bank: 1_000_000 }, "2026-12-02");
    expect(weekCoverSentence(short)).toMatch(/còn thiếu 1\.200\.000đ\.$/);
  });
  it("rounds interest per line", () => {
    expect(sourceInterest({ amount: 333_333, monthlyRate: 1.5 })).toBe(5000);
    expect(sourceInterest({ amount: 1_000_000, monthlyRate: null })).toBe(0);
  });
});

describe("UpdateCapital", () => {
  const line = { kind: "bank_loan", label: "Vay", amount: 1000, monthlyRate: 1, dueDate: null, note: null };
  it("accepts up to 20 lines and rejects bad values", () => {
    expect(UpdateCapital.parse({ sources: Array(20).fill(line) }).sources).toHaveLength(20);
    expect(() => UpdateCapital.parse({ sources: Array(21).fill(line) })).toThrow();
    expect(() => UpdateCapital.parse({ sources: [{ ...line, amount: -1 }] })).toThrow();
    expect(() => UpdateCapital.parse({ sources: [{ ...line, monthlyRate: 11 }] })).toThrow();
    expect(() => UpdateCapital.parse({ sources: [{ ...line, kind: "loan" }] })).toThrow();
    expect(() => UpdateCapital.parse({ sources: [{ ...line, label: " " }] })).toThrow();
    expect(() => UpdateCapital.parse({ sources: [{ ...line, dueDate: "05/12/2026" }] })).toThrow();
  });
});
