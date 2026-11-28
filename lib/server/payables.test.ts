import { expect, it } from "vitest";
import { toCustomer } from "./rows";
import { validateEntryRole } from "./store";
import { buildSummaries, sortSummaries } from "./summaries";
it("maps legacy customer roles and supplier next due without customer risk", () => {
  const c = toCustomer({
    id: "s",
    name: "Supplier",
    created_at: "2026-11-01",
    role: "supplier",
  });
  expect(
    toCustomer({ id: "c", name: "Old", created_at: "2026-11-01" }).role,
  ).toBe("customer");
  const list = buildSummaries(
    [c],
    [
      {
        customerId: "s",
        kind: "purchase",
        amount: 10,
        occurredAt: "2026-11-01",
        voidedAt: null,
        dueDate: "2026-12-01",
      },
    ],
    [],
    new Date("2026-11-28"),
  );
  expect(list[0].nextDue).toEqual({ dueDate: "2026-12-01", amount: 10 });
  expect(list[0].risk.score).toBe(0);
  expect(sortSummaries(list, "due")).toEqual(list);
});
it("rejects cross-role writes and impossible or misplaced due dates", () => {
  expect(() => validateEntryRole("supplier", { kind: "credit" })).toThrow();
  expect(() => validateEntryRole("customer", { kind: "purchase" })).toThrow();
  expect(() =>
    validateEntryRole("supplier", { kind: "payout", dueDate: "2026-12-01" }),
  ).toThrow();
  expect(() =>
    validateEntryRole("supplier", { kind: "purchase", dueDate: "2026-02-30" }),
  ).toThrow();
  expect(() =>
    validateEntryRole("supplier", { kind: "purchase", dueDate: "2026-12-01" }),
  ).not.toThrow();
});
