import OpenAI from "openai";
import { expect, it, vi } from "vitest";
import { DocSchema, checkDoc, scanVision } from "./vision";
import { readFileSync } from "node:fs";
const truth = JSON.parse(
  readFileSync("eval/data/ocr/real-vat-handwritten-01.json", "utf8"),
).expect;
const f = (value: unknown) => ({ value, confidence: 0.9 });
const p = (name: string) => ({
  name: f(name),
  taxCode: f("0123456789"),
  phone: f(null),
  address: f(null),
  bankAccount: f(null),
});
const raw = () =>
  DocSchema.parse({
    ...Object.fromEntries(
      ["formNo", "series", "invoiceNo", "paymentMethod"].map((k) => [
        k,
        f(null),
      ]),
    ),
    ...Object.fromEntries(
      [
        "subtotal",
        "nonTaxable",
        "vatRate",
        "vatAmount",
        "total",
        "totalInWords",
      ].map((k) => [k, f(truth[k])]),
    ),
    docType: truth.docType,
    handwritten: true,
    issueDate: f("2006-06-30"),
    items: truth.items.map((i: object) => ({ ...i, confidence: 0.9 })),
    seller: p("Đại lý"),
    buyer: p("Tiệm"),
  });
it("checks the real invoice's split tax basis and amount in words", () => {
  const doc = checkDoc(raw(), { name: "Tiệm" });
  expect(doc.checks.every((c) => c.ok)).toBe(true);
  expect(doc.ledgerRole).toBe("supplier");
});
it("detects mismatches and lowers confidence", () => {
  const r = raw();
  r.total.value = 1;
  r.issueDate.value = "2026-02-30";
  r.seller.taxCode.value = "123";
  r.vatAmount.value = 9;
  const doc = checkDoc(r, { name: "Khác" });
  expect(doc.ledgerRole).toBeNull();
  expect(doc.checks.filter((c) => !c.ok).map((c) => c.rule)).toEqual(
    expect.arrayContaining([
      "total_math",
      "words_match",
      "date_valid",
      "tax_code_valid",
      "vat_math",
    ]),
  );
  expect(doc.total.confidence).toBe(0.5);
});
it("classifies then reads with high detail, and retries once for failed checks", async () => {
  const wrong = raw();
  wrong.total.value = 1;
  const create = vi
    .fn()
    .mockResolvedValueOnce({
      output_text: JSON.stringify({ type: "vat_invoice" }),
    })
    .mockResolvedValueOnce({ output_text: JSON.stringify(wrong) })
    .mockResolvedValueOnce({ output_text: JSON.stringify(raw()) });
  const ai = {
    model: "fake",
    client: { responses: { create } },
  } as unknown as ReturnType<typeof import("./vision").visionClient>;
  const result = await scanVision(
    new File(["x"], "x.jpg", { type: "image/jpeg" }),
    { name: "Tiệm" },
    [],
    ai,
  );
  expect(result.modelCalls).toBe(3);
  expect(result.doc?.total.value).toBe(truth.total);
  expect(
    create.mock.calls.every(
      ([arg]) => arg.input[0].content[0].detail === "high",
    ),
  ).toBe(true);
});

it("falls back after a pro transport timeout and keeps subsequent reads on the fallback model", async () => {
  const create = vi
    .fn()
    .mockRejectedValueOnce(
      new OpenAI.APIConnectionError({ message: "timeout" }),
    )
    .mockResolvedValueOnce({
      output_text: JSON.stringify({ type: "vat_invoice" }),
    })
    .mockResolvedValueOnce({ output_text: JSON.stringify(raw()) });
  const ai = {
    model: "gpt-5.5-pro",
    client: { responses: { create } },
  } as unknown as ReturnType<typeof import("./vision").visionClient>;
  const result = await scanVision(
    new File(["x"], "x.jpg", { type: "image/jpeg" }),
    { name: "Tiệm" },
    [],
    ai,
  );
  expect(result.modelCalls).toBe(3);
  expect(create.mock.calls.map(([params]) => params.model)).toEqual([
    "gpt-5.5-pro",
    "gpt-5.5",
    "gpt-5.5",
  ]);
});
