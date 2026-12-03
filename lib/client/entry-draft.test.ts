import { describe, expect, it } from "vitest";
import type { CustomerSummary, ParseEntryResponse } from "@/lib/contracts";
import { voiceEntryDraft } from "./entry-draft";
const party = (
  id: string,
  name: string,
  role: "customer" | "supplier" = "customer",
): CustomerSummary => ({
  id,
  name,
  role,
  phone: null,
  note: null,
  createdAt: "2026-12-03",
  balance: 70000,
  nextDue: null,
  oldestUnpaidAt: null,
  lastPaymentAt: null,
  risk: { score: 0, level: "low", reasons: [], explanation: "" },
});
const customer = party("customer", "Quán cơm Bình Dân");
const supplier = party("supplier", customer.name, "supplier");
const parsed = (
  patch: Partial<ParseEntryResponse["parsed"]> = {},
): ParseEntryResponse => ({
  parsed: {
    kind: "credit",
    customerName: customer.name,
    amount: 85000,
    items: [{ name: "mì", qty: 2 }],
    confidence: 1,
    ...patch,
  },
  candidates: [],
  warnings: [],
  usedAi: false,
});
describe("voice entry drafts stay in the chosen screen until explicit confirmation", () => {
  it("matches normalized names within the correct role, preserves quantities and amount", () => {
    const result = voiceEntryDraft(
      "credit",
      parsed({ customerName: "quan com binh dan" }),
      [supplier, customer],
    );
    expect(result).toMatchObject({
      ok: true,
      partyId: customer.id,
      amount: 85000,
      items: [{ name: "mì", qty: 2 }],
    });
    expect(
      voiceEntryDraft(
        "purchase",
        parsed({ kind: "purchase", dueDate: "2026-12-18" }),
        [customer, supplier],
      ),
    ).toMatchObject({ ok: true, partyId: supplier.id, dueDate: "2026-12-18" });
  });
  it("does not switch kind silently, including supplier payouts", () => {
    for (const kind of ["payment", "purchase", "payout"] as const)
      expect(voiceEntryDraft(kind, parsed(), [customer])).toMatchObject({
        ok: false,
      });
  });
  it("never picks a party of the wrong role from candidates", () => {
    const response = parsed({ kind: "purchase", customerName: "Tên chưa có" });
    response.candidates = [{ id: customer.id, name: customer.name }];
    expect(
      voiceEntryDraft("purchase", response, [customer, supplier], customer.id),
    ).toMatchObject({ ok: true, partyId: "", newPartyName: "Tên chưa có" });
  });
  it("requires a choice for ambiguous names even when only one candidate is returned", () => {
    const response = parsed();
    response.candidates = [{ id: customer.id, name: customer.name }];
    const draft = voiceEntryDraft("credit", response, [
      customer,
      { ...customer, id: "duplicate-name" },
    ]);
    expect(draft).toMatchObject({ ok: true, partyId: "", newPartyName: "" });
    if (draft.ok) expect(draft.warnings.join(" ")).toContain("Có nhiều tên");
  });
  it("keeps an existing selection only when no other name was spoken", () => {
    expect(
      voiceEntryDraft(
        "payment",
        parsed({ kind: "payment", customerName: null }),
        [customer],
        customer.id,
      ),
    ).toMatchObject({ ok: true, partyId: customer.id });
    expect(
      voiceEntryDraft(
        "payment",
        parsed({ kind: "payment", customerName: "Tên mới" }),
        [customer],
        customer.id,
      ),
    ).toMatchObject({ ok: true, partyId: "", newPartyName: "Tên mới" });
  });
  it("does not invent missing money, preserves warnings, and excludes unsupported credit due dates", () => {
    const response = parsed({
      amount: null,
      confidence: 0.2,
      dueDate: "2026-12-18",
    });
    response.warnings = ["Kiểm tra món hàng"];
    const draft = voiceEntryDraft("credit", response, [customer]);
    expect(draft).toMatchObject({ ok: true, amount: null, dueDate: null });
    if (draft.ok)
      expect(draft.warnings).toEqual(
        expect.arrayContaining([
          "Kiểm tra món hàng",
          expect.stringContaining("Chưa nghe rõ số tiền"),
          expect.stringContaining("chưa rõ"),
        ]),
      );
    expect(response.warnings).toEqual(["Kiểm tra món hàng"]);
  });
});
