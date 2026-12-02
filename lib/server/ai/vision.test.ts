import OpenAI from "openai";
import { expect, it, vi } from "vitest";
import { DocSchema, checkDoc, isoDate, scanVision } from "./vision";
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
  r.totalInWords.value = "hai đồng"; // contradicts everything → nothing can be repaired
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
it("reads a handwritten amount from an isolated enlarged crop and retains disagreement", async () => {
  const wrong = raw();
  wrong.total.value = 516936789;
  const sharp = (await import("sharp")).default;
  const bytes = await sharp({
    create: { width: 200, height: 100, channels: 3, background: "#eee" },
  })
    .png()
    .toBuffer();
  const create = vi.fn(
    async (params: { text: { format: { name: string } } }) => ({
      output_text: JSON.stringify(
        params.text.format.name === "classification"
          ? { type: "vat_invoice", handwritten: false }
          : params.text.format.name === "money_regions"
            ? {
                bbox: [
                  {
                    field: "total",
                    box: { x: 0.5, y: 0.5, width: 0.4, height: 0.1 },
                  },
                ],
              }
            : params.text.format.name.startsWith("document")
              ? {
                  ...wrong,
                  bbox: [
                    {
                      field: "total",
                      box: { x: 0.5, y: 0.5, width: 0.4, height: 0.1 },
                    },
                  ],
                }
              : { value: String(truth.total) },
      ),
    }),
  );
  const ai = {
    model: "fake",
    client: { responses: { create } },
  } as unknown as ReturnType<typeof import("./vision").visionClient>;
  const result = await scanVision(
    new File([new Uint8Array(bytes)], "x.png", { type: "image/png" }),
    { name: "Tiệm" },
    [],
    ai,
  );
  expect(result.modelCalls).toBe(6); // classify + summary + details + locate + 2 crop reads
  expect(result.doc?.total.value).toBe(truth.total);
  expect(result.doc?.total.confidence).toBeLessThanOrEqual(0.4);
  expect(result.warnings.join(" ")).toContain("516.936.789");
});

it("falls back after a pro transport timeout and keeps subsequent reads on the fallback model", async () => {
  // Answers by requested schema (calls run in parallel), failing every pro call like a timed-out model.
  const create = vi.fn(
    async (params: { model: string; text: { format: { name: string } } }) => {
      if (params.model === "gpt-5.5-pro")
        throw new OpenAI.APIConnectionError({ message: "timeout" });
      return {
        output_text: JSON.stringify(
          params.text.format.name === "classification"
            ? { type: "vat_invoice", handwritten: false }
            : params.text.format.name === "money_regions"
              ? { bbox: [] }
              : { ...raw(), handwritten: false, bbox: null },
        ),
      };
    },
  );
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
  expect(result.doc?.total.value).toBe(truth.total);
  const models = create.mock.calls.map(([params]) => params.model);
  expect(models.filter((m) => m === "gpt-5.5")).toHaveLength(4); // classify + summary + details + early locate (vòng 16, huỷ khi không cần)
  expect(models.at(-1)).toBe("gpt-5.5");
});

it("repairs one misread number from the redundancy printed on the invoice, without re-reading", async () => {
  const misread = raw();
  misread.handwritten = false;
  misread.total.value = 516986783; // last digit misread
  misread.vatAmount.value = 36285289; // one digit misread
  const create = vi.fn(async (p: { text: { format: { name: string } } }) => ({
    output_text: JSON.stringify(
      p.text.format.name === "classification"
        ? { type: "vat_invoice", handwritten: false }
        : p.text.format.name === "money_regions"
          ? { bbox: [] }
          : { ...misread, bbox: null },
    ),
  }));
  const ai = {
    model: "fake",
    client: { responses: { create } },
  } as unknown as ReturnType<typeof import("./vision").visionClient>;
  const r = await scanVision(
    new File(["x"], "x.jpg", { type: "image/jpeg" }),
    { name: "Tiệm" },
    [],
    ai,
  );
  expect(r.modelCalls).toBe(4); // classify + summary + details + early locate (vòng 16, huỷ khi không cần)
  expect(r.doc?.total.value).toBe(truth.total);
  expect(r.doc?.vatAmount.value).toBe(truth.vatAmount);
  expect(r.doc?.total.confidence).toBeLessThanOrEqual(0.75);
  expect(r.doc?.checks.every((c) => c.ok)).toBe(true);
});

it("does not count missing (cropped) fields as failed checks", () => {
  const cropped = raw();
  cropped.issueDate.value = null;
  cropped.seller.taxCode.value = null;
  cropped.buyer.taxCode.value = null;
  const doc = checkDoc(cropped, { name: "Tiệm" });
  expect(doc.checks.map((c) => c.rule)).not.toContain("date_valid");
  expect(doc.checks.map((c) => c.rule)).not.toContain("tax_code_valid");
  expect(doc.checks.every((c) => c.ok)).toBe(true);
});

it("normalizes dates and placeholder dashes", () => {
  const now = new Date("2026-12-02T03:00:00Z");
  expect(isoDate("02/12/2026", now)).toBe("2026-12-02");
  expect(isoDate("2-12-26", now)).toBe("2026-12-02");
  expect(isoDate("5/1", now)).toBe("2026-01-05");
  expect(isoDate("—", now)).toBeNull();
  const r = raw();
  r.formNo.value = "—";
  r.issueDate.value = "30/06/2006";
  const doc = checkDoc(r, { name: "Tiệm" });
  expect(doc.formNo.value).toBeNull();
  expect(doc.issueDate.value).toBe("2006-06-30");
});

it("always asks to verify money on handwritten documents", () => {
  const doc = checkDoc(raw(), { name: "Tiệm" });
  expect(doc.total.confidence).toBeLessThan(0.6);
});

it("recognises the shop as buyer despite accent placement and punctuation", () => {
  const r = raw();
  r.seller.name.value = "Đại lý nước giải khát Thành Công";
  r.buyer.name.value = "Cửa hàng Tạp Hoá Phú Lộc.";
  expect(checkDoc(r, { name: "Tạp hóa Phú Lộc" }).ledgerRole).toBe("supplier");
});

it("independently reads handwritten book money and keeps warnings", async () => {
  const sharp = (await import("sharp")).default;
  const image = await sharp({
    create: { width: 100, height: 100, channels: 3, background: "#eee" },
  })
    .png()
    .toBuffer();
  const create = vi.fn(async (p: { text: { format: { name: string } } }) => ({
    output_text: JSON.stringify(
      p.text.format.name === "classification"
        ? { type: "book", handwritten: true }
        : p.text.format.name === "money_regions"
          ? {
              bbox: [
                {
                  field: "lines.0.amount",
                  box: { x: 0.5, y: 0.5, width: 0.3, height: 0.1 },
                },
              ],
            }
          : p.text.format.name === "book"
            ? {
                lines: [
                  {
                    partyName: "Tiệm",
                    kind: "credit",
                    amount: 50000,
                    date: null,
                    confidence: 0.9,
                  },
                ],
                bbox: [
                  {
                    field: "lines.0.amount",
                    box: { x: 0.5, y: 0.5, width: 0.3, height: 0.1 },
                  },
                ],
              }
            : p.text.format.name === "isolated_cell"
              ? { value: "60.000" }
              : { ...raw(), bbox: null },
    ),
  }));
  const ai = {
    model: "fake",
    client: { responses: { create } },
  } as unknown as ReturnType<typeof import("./vision").visionClient>;
  const output = await scanVision(
    new File([new Uint8Array(image)], "x.png", { type: "image/png" }),
    { name: "Tiệm" },
    [],
    ai,
  );
  expect(output.lines[0]).toMatchObject({ amount: 60000, confidence: 0.4 });
  expect(output.warnings.join(" ")).toContain("50000 hoặc 60000");
});

it("recovers malformed classification output without treating it as bad user input", async () => {
  const create = vi.fn(
    async (p: { model: string; text: { format: { name: string } } }) => ({
      output_text:
        p.model === "gpt-6.2-sol" && p.text.format.name === "classification"
          ? "crosssales"
          : JSON.stringify(
              p.text.format.name === "classification"
                ? { type: "vat_invoice", handwritten: false }
                : p.text.format.name === "money_regions"
                  ? { bbox: [] }
                  : { ...raw(), handwritten: false },
            ),
    }),
  );
  const ai = {
    model: "gpt-6.2-sol",
    client: { responses: { create } },
  } as unknown as ReturnType<typeof import("./vision").visionClient>;
  const output = await scanVision(
    new File(["x"], "x.jpg", { type: "image/jpeg" }),
    { name: "Tiệm" },
    [],
    ai,
  );
  expect(output.doc?.total.value).toBe(truth.total);
  expect(output.modelCalls).toBe(5); // classify, classify retry, summary, items, early locate
  expect(
    create.mock.calls.some(
      ([p]) => p.model === "gpt-5.5" && p.text.format.name === "classification",
    ),
  ).toBe(true);
});
