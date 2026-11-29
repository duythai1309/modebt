import { expect, it } from "vitest";
import { buildStatement } from "./statement";
import type { Customer, Entry, Shop } from "@/lib/contracts";
const shop: Shop = {
  id: "s",
  name: "Tiệm Ba",
  bankBin: "970422",
  bankAccount: "0123456789",
  bankAccountName: "TAP HOA PHU LOC",
};
const customer: Customer = {
  role: "customer",
  id: "c",
  name: "Chị Lan",
  phone: "0901234567",
  note: "private",
  createdAt: "2026-11-01T00:00:00Z",
};
const entry = (
  id: string,
  amount: number,
  kind: Entry["kind"] = "credit",
): Entry => ({
  id,
  customerId: "c",
  kind,
  amount,
  items: [],
  note: null,
  occurredAt: `2026-11-${id}T00:00:00Z`,
  source: "manual",
  voidedAt: null,
  voidReason: null,
  replacesEntryId: null,
  dueDate: null,
});
it("projects only public fields, excludes voided and other customers, orders newest first", () => {
  const result = buildStatement(
    shop,
    customer,
    [
      entry("01", 85000),
      entry("02", 20000, "payment"),
      { ...entry("03", 100), voidedAt: "today" },
      { ...entry("04", 999), customerId: "other" },
    ],
    new Date("2026-11-28T00:00:00Z"),
  );
  expect(result.balance).toBe(65000);
  expect(result.entries[0].kind).toBe("payment");
  expect(result.entries).toHaveLength(2);
  expect(result.vietqr?.payload).toContain("65000");
  expect(JSON.stringify(result)).not.toContain(customer.phone);
  expect(result).not.toHaveProperty("risk");
  expect(result.entries[0]).not.toHaveProperty("customerId");
});
it("omits QR with no bank, zero or overpaid balance", () => {
  expect(
    buildStatement(
      { ...shop, bankBin: null },
      customer,
      [entry("01", 100)],
      new Date(),
    ).vietqr,
  ).toBeNull();
  expect(
    buildStatement(shop, customer, [entry("01", 100, "payment")], new Date())
      .vietqr,
  ).toBeNull();
});

it("refuses supplier statements", () => {
  expect(() =>
    buildStatement(shop, { ...customer, role: "supplier" }, [], new Date()),
  ).toThrow();
});
