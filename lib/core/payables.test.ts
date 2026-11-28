import { expect, it } from "vitest";
import { balance, dueSchedule } from "./ledger";
const now = new Date("2026-11-28T17:30:00Z");
const entry = (
  kind: "purchase" | "payout",
  amount: number,
  dueDate: string | null,
  occurredAt = "2026-11-16T00:00:00Z",
) => ({ kind, amount, dueDate, occurredAt, voidedAt: null });
it("pays earliest due first, including partial lots and unsorted purchases", () => {
  const es = [
    entry("purchase", 600000, "2026-12-13"),
    entry("purchase", 1000000, "2026-12-01"),
    entry("payout", 400000, null),
  ];
  expect(balance(es)).toBe(1200000);
  expect(dueSchedule(es, now)).toEqual([
    { dueDate: "2026-12-01", amount: 600000 },
    { dueDate: "2026-12-13", amount: 600000 },
  ]);
});
it("groups dates, ignores voided and customer entries, handles surplus and missing dates", () => {
  const es = [
    entry("purchase", 40, "2026-12-01"),
    entry("purchase", 60, "2026-12-01"),
    entry("purchase", 20, null),
  ];
  expect(dueSchedule(es, now)).toEqual([
    { dueDate: "2026-11-16", amount: 20 },
    { dueDate: "2026-12-01", amount: 100 },
  ]);
  expect(dueSchedule([...es, entry("payout", 200, null)], now)).toEqual([]);
  expect(
    dueSchedule(
      es.map((e) => ({ ...e, voidedAt: "2026-11-28" })),
      now,
    ),
  ).toEqual([]);
  expect(dueSchedule([{ ...es[0], kind: "credit" }], now)).toEqual([]);
});
