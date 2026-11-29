import { describe, expect, it } from "vitest";
import {
  aging,
  balance,
  explainRisk,
  riskScore,
  unpaidCredits,
} from "./ledger";

const now = new Date("2026-11-28T10:00:00+07:00");
const daysAgo = (d: number) =>
  new Date(now.getTime() - d * 86_400_000).toISOString();
const credit = (amount: number, d: number, voided = false) => ({
  kind: "credit" as const,
  amount,
  occurredAt: daysAgo(d),
  voidedAt: voided ? daysAgo(0) : null,
});
const payment = (amount: number, d: number) => ({
  kind: "payment" as const,
  amount,
  occurredAt: daysAgo(d),
  voidedAt: null,
});

describe("balance", () => {
  it("ignores voided entries", () =>
    expect(
      balance([
        credit(100_000, 3),
        credit(50_000, 2, true),
        payment(30_000, 1),
      ]),
    ).toBe(70_000));
});

describe("unpaidCredits / aging (FIFO)", () => {
  const es = [
    credit(100_000, 40),
    credit(50_000, 10),
    credit(20_000, 2),
    payment(120_000, 1),
  ];
  it("pays oldest first", () =>
    expect(unpaidCredits(es)).toEqual([
      { occurredAt: daysAgo(10), remaining: 30_000 },
      { occurredAt: daysAgo(2), remaining: 20_000 },
    ]));
  it("buckets remaining by age", () =>
    expect(aging(es, now)).toEqual({
      d0_7: 20_000,
      d8_30: 30_000,
      d31plus: 0,
    }));
});

describe("riskScore", () => {
  it("is zero when nothing is owed", () =>
    expect(
      riskScore({
        entries: [credit(10_000, 50), payment(10_000, 1)],
        promises: [],
        now,
      }),
    ).toEqual({ score: 0, level: "low", reasons: [] }));
  it("adds overdue, missed promises, growth and no payment", () => {
    const r = riskScore({
      entries: [
        credit(100_000, 45),
        credit(50_000, 20),
        credit(40_000, 12),
        credit(30_000, 5),
      ],
      promises: [
        { status: "missed" },
        { status: "missed" },
        { status: "kept" },
      ],
      now,
    });
    expect(r.reasons.map((x) => x.code).sort()).toEqual([
      "balance_growing",
      "missed_promises",
      "no_payment_days",
      "overdue_days",
    ]);
    expect(r.score).toBe(100);
    expect(r.level).toBe("high");
  });
  it("medium example: 20 days overdue + 1 missed", () => {
    const r = riskScore({
      entries: [credit(80_000, 20), payment(10_000, 3)],
      promises: [{ status: "missed" }],
      now,
    });
    expect(r.score).toBe(40);
    expect(r.level).toBe("medium");
  });
});

describe("explainRisk", () => {
  it("writes a Vietnamese sentence with the numbers", () =>
    expect(
      explainRisk(
        [
          { code: "overdue_days", value: 45 },
          { code: "missed_promises", value: 2 },
        ],
        "Anh Tuấn",
      ),
    ).toBe("Anh Tuấn có khoản chưa thu đã 45 ngày, lỡ hẹn thanh toán 2 lần."));
  it("handles no reasons", () =>
    expect(explainRisk([], "Chị Lan")).toBe(
      "Chị Lan chưa có dấu hiệu rủi ro.",
    ));
});

it("retains overpayment for future credits and respects age boundaries", () => {
  expect(unpaidCredits([payment(100000, 5), credit(80000, 2)])).toEqual([]);
  expect(
    aging([credit(7, 7), credit(8, 8), credit(30, 30), credit(31, 31)], now),
  ).toEqual({ d0_7: 7, d8_30: 38, d31plus: 31 });
});
