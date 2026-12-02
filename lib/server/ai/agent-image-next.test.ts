import { expect, it } from "vitest";
import { imageProposal } from "./agent-image";
import { mockAgent } from "@/lib/core/agent-mock";
import type { ScanDoc, ScanLine } from "@/lib/contracts";

const f = (value: unknown) => ({ value, confidence: 1 });
const party = (name: string | null) => ({
  name: f(name),
  taxCode: f(null),
  address: f(null),
  phone: f(null),
  bankAccount: f(null),
});
const doc = {
  seller: party("Gia dụng An Phát"),
  buyer: party("Quán cơm Bình Dân"),
  total: f(1250000),
  issueDate: f("2026-12-01"),
  items: [],
  ledgerRole: null,
  checks: [],
} as unknown as ScanDoc;
const now = new Date("2026-12-02T03:00:00Z");
const P = (name: string, role: "customer" | "supplier", i: number) => ({
  id: `10000000-0000-4000-8000-00000000000${i}`,
  name,
  role,
  balance: 0,
});

it("invoice with unknown direction asks with two tap choices that are full commands", () => {
  const r = imageProposal(
    { kind: "invoice", doc, lines: [], warnings: [], usedAi: true },
    "",
    [],
    now,
  );
  expect(r.actions).toEqual([]);
  const card = r.cards.find((c) => c.type === "choices") as {
    question: string;
    options: string[];
  };
  expect(card.question).toBe(r.reply);
  expect(card.options).toEqual([
    "Nhập hàng chịu của Gia dụng An Phát 1.250.000đ",
    "Ghi Quán cơm Bình Dân mua chịu 1.250.000đ",
  ]);
  expect(r.cards.some((c) => c.type === "document")).toBe(true);
});
it("each invoice choice becomes the right proposal when sent", () => {
  const r = imageProposal(
    { kind: "invoice", doc, lines: [], warnings: [], usedAi: true },
    "",
    [],
    now,
  );
  const [buy, sell] = (
    r.cards.find((c) => c.type === "choices") as { options: string[] }
  ).options;
  const ctx = {
    now: now.toISOString(),
    parties: [
      {
        ...P("Gia dụng An Phát", "supplier", 1),
        phone: null,
        note: null,
        createdAt: "",
        nextDue: null,
        oldestUnpaidAt: null,
        lastPaymentAt: null,
        risk: { score: 0, level: "low", reasons: [], explanation: "" },
      },
    ],
    entries: [],
    promises: [],
    figures: [],
  } as never;
  expect(
    mockAgent(
      { source: "text", messages: [{ role: "user", text: buy }] },
      ctx,
      { tool: "record_entry" },
    ).actions[0].entry,
  ).toMatchObject({
    kind: "purchase",
    partyName: "Gia dụng An Phát",
    amount: 1250000,
  });
  expect(
    mockAgent(
      { source: "text", messages: [{ role: "user", text: sell }] },
      ctx,
      { tool: "record_entry" },
    ).actions[0].entry,
  ).toMatchObject({
    kind: "credit",
    partyName: "Quán cơm Bình Dân",
    amount: 1250000,
  });
});
it("offers only the side whose name was read", () => {
  const half = { ...doc, buyer: party(null) } as unknown as ScanDoc;
  const r = imageProposal(
    { kind: "invoice", doc: half, lines: [], warnings: [], usedAi: true },
    "",
    [],
    now,
  );
  expect(
    (r.cards.find((c) => c.type === "choices") as { options: string[] })
      .options,
  ).toEqual([
    "Nhập hàng chịu của Gia dụng An Phát 1.250.000đ",
    "Ghi sổ khác: để mình nói lại",
  ]);
});

const line = (partyName: string, amount: number): ScanLine =>
  ({
    partyName,
    partyId: null,
    role: "customer",
    kind: "credit",
    amount,
    date: null,
    dueDate: null,
    confidence: 0.9,
    items: [],
    note: null,
  }) as ScanLine;
it("book page with a duplicated name still imports the clear lines and asks to pick for the rest", () => {
  const parties = [
    P("Chị Nhi", "customer", 1),
    P("Chị Nhi", "customer", 2),
    P("Anh Tuấn", "customer", 3),
  ];
  const r = imageProposal(
    {
      kind: "book",
      lines: [line("Anh Tuấn", 50000), line("Chị Nhi", 200000)],
      warnings: [],
      usedAi: true,
    },
    "",
    parties,
    now,
  );
  expect(r.actions).toHaveLength(2);
  expect(r.actions[0]).toMatchObject({
    kind: "import",
    import: { lines: [{ partyName: "Anh Tuấn", amount: 50000 }] },
  });
  expect(r.actions[1]).toMatchObject({
    kind: "entry",
    entry: {
      partyId: null,
      partyName: "Chị Nhi",
      amount: 200000,
      kind: "credit",
    },
  });
  expect(r.actions[1].candidates.map((c) => c.partyId)).toEqual([
    parties[0].id,
    parties[1].id,
  ]);
  expect(r.reply).toContain("chọn đúng");
});
it("never exceeds three proposals; extra duplicated lines are named in the reply", () => {
  const parties = [
    P("Chị Nhi", "customer", 1),
    P("Chị Nhi", "customer", 2),
    P("Cô Lan", "customer", 3),
    P("Cô Lan", "customer", 4),
    P("Bé Na", "customer", 5),
    P("Bé Na", "customer", 6),
  ];
  const r = imageProposal(
    {
      kind: "book",
      lines: [
        line("Anh Tuấn", 50000),
        line("Chị Nhi", 1000),
        line("Cô Lan", 2000),
        line("Bé Na", 3000),
      ],
      warnings: [],
      usedAi: true,
    },
    "",
    parties,
    now,
  );
  expect(r.actions.length).toBeLessThanOrEqual(3);
  expect(r.reply).toContain("Bé Na");
});
