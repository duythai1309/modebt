import { expect, it } from "vitest";
import { imageProposal } from "./agent-image";
import type { ScanDoc } from "@/lib/contracts";
const p = {
  name: { value: "Đại lý", confidence: 1 },
  taxCode: { value: null },
  address: { value: null },
  phone: { value: null },
};
const doc = {
  seller: p,
  buyer: p,
  total: { value: 600000, confidence: 1 },
  ledgerRole: null,
  checks: [],
} as unknown as ScanDoc;
const now = new Date("2026-12-02T00:00:00Z");
it("requires a role when the shop cannot be identified and blocks viewer writes", () => {
  for (const [text, viewer] of [
    ["", false],
    ["nhập hàng", true],
  ] as const)
    expect(
      imageProposal(
        { kind: "invoice", doc, lines: [], warnings: [], usedAi: true },
        text,
        [],
        now,
        viewer,
      ).actions,
    ).toEqual([]);
});

it("builds a single import proposal for a complete book page", () => {
  const scan = {
    kind: "book" as const,
    lines: [
      {
        partyName: "Anh Tuấn",
        partyId: null,
        role: "customer" as const,
        kind: "credit" as const,
        amount: 50000,
        date: null,
        dueDate: null,
        confidence: 0.9,
        items: [],
        note: null,
      },
    ],
    usedAi: true,
    warnings: [],
  };
  expect(imageProposal(scan, "", [], now).actions[0]).toMatchObject({
    kind: "import",
    import: { lines: [{ partyName: "Anh Tuấn", amount: 50000 }] },
  });
  expect(imageProposal(scan, "", [], now, true).actions).toEqual([]);
});
it("builds an invoice proposal when accompanying text establishes the role", () => {
  const r = imageProposal(
    { kind: "invoice", doc, lines: [], warnings: [], usedAi: true },
    "nhập hóa đơn này hạn 15 ngày",
    [],
    now,
  );
  expect(r.actions[0]).toMatchObject({
    entry: {
      kind: "purchase",
      partyId: null,
      amount: 600000,
      dueDate: "2026-12-17",
    },
  });
});

it("preserves isolated-read disagreements in the action awaiting confirmation", () => {
  const warning =
    "Tiền thuế đọc được 36.285.269đ hoặc 36.285.569đ — kiểm tra ảnh.";
  const response = imageProposal(
    { kind: "invoice", doc, lines: [], warnings: [warning], usedAi: true },
    "nhập hóa đơn này",
    [],
    now,
  );
  expect(response.actions[0].warnings).toContain(warning);
});
