import { expect, it } from "vitest";
import { buildSummaries, sortSummaries, effectivePromises } from "./summaries";
const now = new Date("2026-11-28T03:00:00Z");
const customers = ["Lan", "Tuấn"].map((name, i) => ({
  id: String(i),
  role: "customer" as const,
  name,
  phone: null,
  note: null,
  createdAt: now.toISOString(),
}));
const entries = [
  {
    customerId: "0",
    kind: "credit" as const,
    amount: 100000,
    occurredAt: "2026-11-27T00:00:00Z",
    voidedAt: null,
  },
  {
    customerId: "1",
    kind: "credit" as const,
    amount: 50000,
    occurredAt: "2026-10-01T00:00:00Z",
    voidedAt: null,
  },
];
it("builds independent customer balances/risk and sorts without mutation", () => {
  const list = buildSummaries(
    customers,
    entries,
    [{ customerId: "1", status: "missed" }],
    now,
  );
  expect(list[0].balance).toBe(100000);
  expect(list[1].risk.score).toBe(65);
  expect(sortSummaries(list, "balance")[0].name).toBe("Lan");
  expect(sortSummaries(list, "risk")[0].name).toBe("Tuấn");
  expect(sortSummaries(list, "overdue")[0].name).toBe("Tuấn");
  expect(list[0].name).toBe("Lan");
});
it("expires promises by Vietnam calendar date without changing stored data", () => {
  const p = {
    id: "p",
    customerId: "0",
    amount: 100,
    dueDate: "2026-11-27",
    status: "open" as const,
  };
  expect(
    effectivePromises([p], new Date("2026-11-27T18:00:00Z"))[0].status,
  ).toBe("missed");
  expect(p.status).toBe("open");
});
