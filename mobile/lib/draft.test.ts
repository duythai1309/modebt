import { describe, it, expect } from "vitest";
import { draftFromParsed, changeDraftKind } from "./draft";
import {
  CreateEntry,
  type ParseEntryResponse,
  type Customer,
} from "../shared/contracts";
const customer = {
  id: "00000000-0000-4000-8000-000000000003",
  name: "Quán cơm Bình Dân",
  role: "customer",
} as const;
const supplier = {
  id: "00000000-0000-4000-8000-000000000007",
  name: "Đại lý nước giải khát Thành Công",
  role: "supplier",
} as const;
const result: ParseEntryResponse = {
  parsed: {
    customerName: "Ăn cơm bìm dân",
    kind: "payment",
    amount: 70000,
    confidence: 0.94,
    items: [],
  },
  candidates: [customer],
  warnings: [],
  usedAi: true,
};
describe("voice draft candidate resolution", () => {
  it("uses the first valid candidate ID and canonical name despite a misheard name", () => {
    const d = draftFromParsed("Ăn cơm bìm dân trả bảy mươi nghìn.", result, [
      customer,
      supplier,
    ]);
    expect(d).toMatchObject({
      customerId: customer.id,
      customerName: customer.name,
      kind: "payment",
      amountText: "70000",
      dueDate: "",
    });
    expect(
      CreateEntry.safeParse({
        customerId: d.customerId,
        kind: d.kind,
        amount: Number(d.amountText),
        source: d.source,
      }).success,
    ).toBe(true);
  });
  it.each(["credit", "payment", "purchase", "payout"] as const)(
    "filters ranked candidates by the role of %s",
    (kind) => {
      const expected =
        kind === "credit" || kind === "payment" ? customer : supplier;
      const wrong = expected === customer ? supplier : customer;
      const d = draftFromParsed(
        "nghe sai",
        {
          ...result,
          parsed: { ...result.parsed, kind },
          candidates: [wrong, expected],
        },
        [customer, supplier],
      );
      expect(d.customerId).toBe(expected.id);
      expect(d.dueDate.length > 0).toBe(kind === "purchase");
    },
  );
  it("keeps backend ranking instead of the order of the customer list", () => {
    const second = {
      ...customer,
      id: "00000000-0000-4000-8000-000000000004",
      name: "Quán cơm khác",
    };
    expect(
      draftFromParsed(
        "nghe sai",
        { ...result, candidates: [second, customer] },
        [customer, second],
      ).customerId,
    ).toBe(second.id);
  });
  it("offers creation only with no eligible candidate or exact existing name", () => {
    const d = draftFromParsed(
      "nghe sai",
      { ...result, candidates: [supplier] },
      [customer, supplier],
    );
    expect(d.customerId).toBe("");
    expect(d.customerName).toBe("Ăn cơm bìm dân");
    expect(
      draftFromParsed(
        "nghe đúng",
        {
          ...result,
          parsed: { ...result.parsed, customerName: customer.name },
          candidates: [],
        },
        [customer],
      ).customerId,
    ).toBe(customer.id);
  });
  it("does not clear the party when confirming the same kind or another kind in the same role", () => {
    const d = draftFromParsed("nghe sai", result, [customer]);
    expect(changeDraftKind(d, "payment")).toMatchObject({
      customerId: customer.id,
      customerName: customer.name,
      dueDate: "",
    });
    expect(changeDraftKind(d, "credit").customerId).toBe(customer.id);
    const purchase = changeDraftKind(d, "purchase");
    expect(purchase.customerId).toBe("");
    expect(purchase.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(
      changeDraftKind(
        { ...purchase, customerId: supplier.id, customerName: supplier.name },
        "payout",
      ),
    ).toMatchObject({ customerId: supplier.id, dueDate: "" });
  });
});
