import { expect, it } from "vitest";
import { toEntry, toCustomer } from "./rows";
it("maps bigint strings, defaults items and exposes only contract fields", () => {
  const entry = toEntry({
    id: "1",
    customer_id: "2",
    kind: "credit",
    amount: "85000",
    occurred_at: "2026-11-28T00:00:00Z",
    source: "manual",
    shop_id: "private",
  });
  expect(entry.amount).toBe(85000);
  expect(entry.items).toEqual([]);
  expect(entry).not.toHaveProperty("shop_id");
  expect(entry.voidedAt).toBeNull();
});
it("maps customer snake case", () =>
  expect(toCustomer({ id: "1", name: "Lan", created_at: "today" })).toEqual({
    id: "1",
    role: "customer",
    name: "Lan",
    phone: null,
    note: null,
    createdAt: "today",
  }));
it("rejects unsafe numeric amounts", () =>
  expect(() => toEntry({ amount: "9007199254740993" })).toThrow());

it("accepts imported and bank payment entry sources", () => {
  const base = { id:"e",customer_id:"c",kind:"payment",amount:330000,items:[],note:null,occurred_at:"2026-11-29T00:00:00Z",voided_at:null,void_reason:null,replaces_entry_id:null,due_date:null };
  expect(toEntry({...base,source:"bank"}).source).toBe("bank");
  expect(toEntry({...base,source:"scan"}).source).toBe("scan");
});
