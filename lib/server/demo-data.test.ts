import { expect, it } from "vitest";
import { demoCustomers } from "./demo-data";
import { balance, riskScore } from "@/lib/core/ledger";
it.each(["2026-11-28T03:00:00Z", "2027-03-01T18:00:00Z"])(
  "generates fresh demo risk profiles at %s",
  (iso) => {
    const now = new Date(iso);
    const time = now.getTime();
    const cs = demoCustomers(now);
    expect(cs).toHaveLength(6);
    expect(now.getTime()).toBe(time);
    expect(
      cs.map(
        (c) =>
          riskScore({ entries: c.entries, promises: c.promises, now }).level,
      ),
    ).toEqual(["medium", "high", "low", "low", "high", "low"]);
    expect(balance(cs.find((c) => c.name === "Em Minh")!.entries)).toBe(0);
    for (const c of cs)
      for (const e of c.entries) {
        expect(Number.isInteger(e.amount)).toBe(true);
        expect(e.amount).toBeGreaterThan(0);
      }
    cs[0].entries[0].amount = 1;
    expect(demoCustomers(now)[0].entries[0].amount).toBe(80000);
  },
);
