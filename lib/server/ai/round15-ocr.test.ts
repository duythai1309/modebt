// Round 15 logic regression tests: fake model outputs only, no network.
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it, vi } from "vitest";
import {
  DETAIL_KEYS,
  DocSchema,
  DetailsSchema,
  SummarySchema,
  mergeSplit,
  planRereads,
  scanVision,
  type VisionDraft,
} from "./vision";
import {
  cropForRead,
  cropScale,
  modelImage,
  prepareCropImage,
} from "./vision-crops";
import { markDraft, imageProposal } from "./agent-image";

const truth = JSON.parse(
  readFileSync("eval/data/ocr/synthetic-002.json", "utf8"),
).expect;
const f = (value: unknown, confidence = 0.95) => ({ value, confidence });
const party = (p: Record<string, unknown>) =>
  Object.fromEntries(
    ["name", "taxCode", "address", "phone", "bankAccount"].map((k) => [
      k,
      f(p[k] ?? null),
    ]),
  );
function rawDoc(handwritten: boolean, confidence = 0.95) {
  return DocSchema.parse({
    docType: truth.docType,
    ...Object.fromEntries(
      ["formNo", "series", "invoiceNo", "issueDate", "paymentMethod"].map(
        (k) => [k, f(truth[k])],
      ),
    ),
    seller: party(truth.seller),
    buyer: party(truth.buyer),
    items: truth.items.map((i: object) => ({ ...i, confidence })),
    ...Object.fromEntries(
      [
        "subtotal",
        "nonTaxable",
        "vatRate",
        "vatAmount",
        "total",
        "totalInWords",
      ].map((k) => [k, f(truth[k], confidence)]),
    ),
    handwritten,
  });
}
const FIELDS = [
  "items.0.amount",
  "items.1.amount",
  "items.2.amount",
  "subtotal",
  "nonTaxable",
  "vatAmount",
  "total",
  "totalInWords",
];
const regions = FIELDS.map((field, i) => ({
  field,
  box: {
    x: 0.05 + (i % 4) * 0.23,
    y: 0.1 + Math.floor(i / 4) * 0.4,
    width: 0.2,
    height: 0.1,
  },
}));
const truthCell = (field: string) =>
  field === "totalInWords"
    ? truth.totalInWords
    : String(
        field.startsWith("items.")
          ? truth.items[Number(field.split(".")[1])].amount
          : truth[field],
      );
// A noisy image makes every crop unique, so the fake model can tell which cell it is shown.
const image = await sharp(
  Buffer.from(
    Array.from(
      { length: 400 * 300 * 3 },
      (_, i) => (i * 7919 + (i >> 5) * 31) % 256,
    ),
  ),
  { raw: { width: 400, height: 300, channels: 3 } },
)
  .png()
  .toBuffer();
const cropOf = new Map<string, { field: string; red: boolean }>();
{
  const prepared = await prepareCropImage(image);
  for (const r of regions)
    for (const red of [true, false])
      cropOf.set(
        "data:image/png;base64," +
          (await cropForRead(prepared, r.box, red)).png.toString("base64"),
        { field: r.field, red },
      );
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Params = {
  text: { format: { name: string } };
  input: { content: { image_url: string; detail: string }[] }[];
};
function fakeVision(opts: {
  doc: unknown;
  handwritten: boolean;
  cell?: (field: string, red: boolean) => string | null;
  delay?: Partial<Record<string, number>>;
  fail?: string[];
  fastModel?: string;
}) {
  const seen: {
    name: string;
    detail: string;
    model: string;
    field?: string;
    red?: boolean;
  }[] = [];
  const create = vi.fn(async (params: Params) => {
    const name = params.text.format.name;
    const { image_url, detail } = params.input[0].content[0];
    const cell = cropOf.get(image_url);
    seen.push({
      name,
      detail,
      model: (params as unknown as { model: string }).model,
      ...cell,
    });
    await sleep(opts.delay?.[name] ?? 1);
    if (opts.fail?.includes(name)) throw new Error("upstream down");
    return {
      output_text: JSON.stringify(
        name === "classification"
          ? { type: truth.docType, handwritten: opts.handwritten }
          : name === "money_regions"
            ? { bbox: regions }
            : name.startsWith("document")
              ? opts.doc
              : {
                  value: (opts.cell ?? truthCell)(cell!.field, cell!.red),
                },
      ),
    };
  });
  const ai = {
    model: "fake",
    fastModel: opts.fastModel,
    client: { responses: { create } },
  } as unknown as ReturnType<typeof import("./vision").visionClient>;
  return { ai, seen, create };
}
const file = () =>
  new File([new Uint8Array(image)], "x.png", { type: "image/png" });
const shop = { name: truth.buyer.name };
const count = (seen: { name: string }[], name: string) =>
  seen.filter((s) => s.name === name).length;

it("printed + consistent: only the full read and low-detail classify, final only, no warnings", async () => {
  const { ai, seen } = fakeVision({ doc: rawDoc(false), handwritten: false });
  const drafts: VisionDraft[] = [];
  const r = await scanVision(file(), shop, [], ai, {
    onDraft: (d) => drafts.push(d),
  });
  // Vòng 16: + one early locate started in parallel and aborted once no re-read is needed.
  expect(r.modelCalls).toBe(4);
  expect(seen.find((s) => s.name === "classification")?.detail).toBe("low");
  expect(seen.find((s) => s.name === "document_summary")?.detail).toBe("high");
  expect(seen.find((s) => s.name === "document_details")?.detail).toBe("high");
  expect(drafts).toEqual([]);
  expect(r.warnings).toEqual([]);
  expect(r.doc?.pending).toEqual([]);
  expect(r.doc?.total.value).toBe(truth.total);
  expect(r.doc?.checks.every((c) => c.ok)).toBe(true);
});

it("handwritten + consistent: one isolated read per cell (no vote), still 'cần kiểm tra'", async () => {
  const { ai, seen } = fakeVision({
    doc: rawDoc(true),
    handwritten: true,
    delay: { document_summary: 400, document_details: 400 }, // full read slower than locate + crops, as in production
  });
  const drafts: VisionDraft[] = [];
  const r = await scanVision(file(), shop, [], ai, {
    onDraft: (d) => drafts.push(d),
  });
  expect(count(seen, "isolated_cell")).toBe(FIELDS.length);
  expect(
    seen.filter((s) => s.name === "isolated_cell").every((s) => s.red),
  ).toBe(true);
  expect(r.modelCalls).toBe(4 + FIELDS.length);
  // Every read finished and agreed before the full read returned → nothing pending → no draft.
  expect(drafts).toEqual([]);
  expect(r.warnings).toEqual([]);
  expect(r.doc?.total.value).toBe(truth.total);
  expect(r.doc?.items.map((i) => i.amount)).toEqual(
    truth.items.map((i: { amount: number }) => i.amount),
  );
  for (const v of [
    r.doc!.total,
    r.doc!.subtotal,
    r.doc!.vatAmount,
    ...r.doc!.items,
  ])
    expect(v.confidence).toBeLessThan(0.6);
  expect(r.doc?.checks.every((c) => c.ok)).toBe(true);
});

it("handwritten: draft is sent with pending cells when the full read finishes first", async () => {
  const { ai } = fakeVision({
    doc: rawDoc(true),
    handwritten: true,
    delay: { isolated_cell: 40 },
  });
  const drafts: VisionDraft[] = [];
  const r = await scanVision(file(), shop, [], ai, {
    onDraft: (d) => drafts.push(d),
  });
  expect(drafts).toHaveLength(1);
  expect(drafts[0].doc.pending).toEqual(
    expect.arrayContaining(["total", "items.0.amount"]),
  );
  expect(drafts[0].doc.total.value).toBe(truth.total);
  expect(r.doc?.pending).toEqual([]);
});

it("a disagreeing single read gets a tie-breaker and is voted; disagreement is retained", async () => {
  const wrong = String(truth.vatAmount + 500);
  const { ai, seen } = fakeVision({
    doc: rawDoc(true),
    handwritten: true,
    cell: (field, red) =>
      field === "vatAmount" && red ? wrong : truthCell(field),
  });
  const r = await scanVision(file(), shop, [], ai);
  const vat = seen.filter((s) => s.field === "vatAmount");
  expect(vat.map((s) => s.red)).toEqual([true, false]);
  expect(r.doc?.vatAmount.value).toBe(truth.vatAmount); // 2 of 3 agree
  expect(r.doc?.vatAmount.confidence).toBeLessThanOrEqual(0.4);
  expect(r.warnings.join(" ")).toContain("Tiền thuế đọc được");
});

it("a cell in a failing check is read twice and voted even on handwritten docs", async () => {
  const doc = rawDoc(true);
  doc.total.value = truth.total + 9; // contradicts total_math and words_match
  const { ai, seen } = fakeVision({ doc, handwritten: true });
  const r = await scanVision(file(), shop, [], ai);
  expect(
    seen
      .filter((s) => s.field === "total")
      .map((s) => s.red)
      .sort(),
  ).toEqual([false, true]);
  expect(r.doc?.total.value).toBe(truth.total);
  expect(r.warnings.join(" ")).toContain("Tổng tiền đọc được");
});

it("printed with a failing check re-reads only the cells in that check, twice each", async () => {
  const doc = rawDoc(false);
  doc.items[1].amount = truth.items[1].amount + 1000; // breaks items_sum only
  doc.totalInWords.value = null; // no words to repair from
  const { ai, seen } = fakeVision({ doc, handwritten: false });
  const r = await scanVision(file(), shop, [], ai);
  const fields = [
    ...new Set(
      seen.filter((s) => s.name === "isolated_cell").map((s) => s.field),
    ),
  ];
  expect(fields.sort()).toEqual(
    [
      "items.0.amount",
      "items.1.amount",
      "items.2.amount",
      "nonTaxable",
      "subtotal",
      "total",
    ].sort(),
  );
  expect(count(seen, "isolated_cell")).toBe(12);
  expect(
    seen
      .filter((s) => s.name === "isolated_cell")
      .every((s) => s.detail === "low"),
  ).toBe(true);
  expect(r.doc?.items[1].amount).toBe(truth.items[1].amount);
  expect(r.warnings.join(" ")).not.toContain("chưa có lần đọc độc lập");
  expect(r.warnings.join(" ")).toContain("Thành tiền dòng 2 đọc được");
});

it("planRereads documents the selective rule", () => {
  const low = rawDoc(false);
  low.items[0].confidence = 0.5;
  expect(
    planRereads(low, shop)
      .filter((c) => c.reads)
      .map((c) => [c.key, c.reads, c.why]),
  ).toEqual([["items.0.amount", 2, "low_confidence"]]);
  expect(planRereads(rawDoc(true), shop).every((c) => c.reads === 1)).toBe(
    true,
  );
  expect(planRereads(rawDoc(false), shop).every((c) => c.reads === 0)).toBe(
    true,
  );
});

it("crop reads use low detail when the enlarged crop fits 512 px; long crops keep high", () => {
  expect(
    cropScale({ x: 0, y: 0, width: 0.1, height: 0.02 }, 2000, 2000),
  ).toEqual({ scale: 2.56, detail: "low" });
  expect(
    cropScale({ x: 0, y: 0, width: 0.05, height: 0.02 }, 1000, 1000),
  ).toEqual({ scale: 3, detail: "low" });
  expect(
    cropScale({ x: 0, y: 0, width: 0.8, height: 0.05 }, 2000, 2000),
  ).toEqual({ scale: 1, detail: "high" });
});

it("downscales only images whose long edge is above 2000 px", async () => {
  const big = await sharp({
    create: { width: 3000, height: 1500, channels: 3, background: "#fff" },
  })
    .jpeg()
    .toBuffer();
  const out = await modelImage(big, "image/jpeg");
  expect(await sharp(out.bytes).metadata()).toMatchObject({
    width: 2000,
    height: 1000,
  });
  const small = await sharp({
    create: { width: 1600, height: 1200, channels: 3, background: "#fff" },
  })
    .png()
    .toBuffer();
  expect((await modelImage(small, "image/png")).bytes).toBe(small);
  const junk = Buffer.from("not an image");
  expect((await modelImage(junk, "image/heic")).bytes).toBe(junk);
});

it("draft actions are marked draft and carry non-UUID ids", () => {
  const doc = {
    ...rawDoc(false),
    checks: [],
    ledgerRole: "supplier" as const,
    pending: ["total"],
  };
  const r = markDraft(
    imageProposal(
      { kind: "invoice", doc, lines: [], warnings: [], usedAi: true },
      "",
      [],
      new Date("2026-12-02T00:00:00Z"),
    ),
  );
  expect(r.actions).toHaveLength(1);
  expect(r.actions[0]).toMatchObject({ id: "draft-0", draft: true });
  expect(r.cards[0]).toMatchObject({
    type: "document",
    doc: { pending: ["total"] },
  });
});

// ---------------- Round 15b: split read ----------------
it("merging the summary and items outputs equals the combined document", () => {
  for (const raw of [rawDoc(false), rawDoc(true, 0.7)]) {
    const combined = DocSchema.parse(structuredClone(raw));
    expect(
      mergeSplit(
        SummarySchema.parse(structuredClone(raw)),
        DetailsSchema.parse(structuredClone(raw)),
      ),
    ).toEqual(combined);
  }
});

it("split read gives the same final doc and warnings as a single combined read", async () => {
  for (const handwritten of [false, true]) {
    const doc = rawDoc(handwritten);
    doc.vatAmount.value = truth.vatAmount + 7; // forces a re-read either way
    const split = await scanVision(
      file(),
      shop,
      [],
      fakeVision({ doc, handwritten }).ai,
    );
    const combined = await scanVision(
      file(),
      shop,
      [],
      fakeVision({ doc, handwritten, fail: ["document_summary"] }).ai,
    );
    expect(split.doc).toEqual(combined.doc);
    expect(split.warnings).toEqual(combined.warnings);
    expect(split.doc?.vatAmount.value).toBe(truth.vatAmount);
  }
});

it.each([["document_summary"], ["document_details"]])(
  "%s failing falls back to one combined read",
  async (name) => {
    const { ai, seen } = fakeVision({
      doc: rawDoc(false),
      handwritten: false,
      fail: [name],
    });
    const r = await scanVision(file(), shop, [], ai);
    expect(count(seen, "document")).toBe(1);
    expect(r.doc?.total.value).toBe(truth.total);
    expect(r.doc?.items).toHaveLength(truth.items.length);
    expect(r.warnings).toEqual([]);
  },
);

it("draft sequence: header+totals first (items pending), then items with re-reads pending, then final", async () => {
  const { ai } = fakeVision({
    doc: rawDoc(true),
    handwritten: true,
    delay: { document_summary: 20, document_details: 400, isolated_cell: 600 },
  });
  const drafts: VisionDraft[] = [];
  const r = await scanVision(file(), shop, [], ai, {
    onDraft: (d) => drafts.push(structuredClone(d)),
  });
  expect(drafts).toHaveLength(2);
  expect(drafts[0].doc.items).toEqual([]);
  expect(drafts[0].doc.pending).toEqual(
    expect.arrayContaining(["items", "total"]),
  );
  expect(drafts[0].doc.total.value).toBe(truth.total);
  expect(drafts[0].doc.total.confidence).toBeLessThan(0.6); // handwritten stays "cần kiểm tra"
  expect(drafts[1].doc.items).toHaveLength(truth.items.length);
  expect(drafts[1].doc.pending).not.toContain("items");
  expect(drafts[1].doc.pending).toEqual(
    expect.arrayContaining(["items.0.amount"]),
  );
  expect(r.doc?.pending).toEqual([]);
});

it("printed: one header draft when items are slow, final when they arrive (nothing to re-read)", async () => {
  const { ai } = fakeVision({
    doc: rawDoc(false),
    handwritten: false,
    delay: { document_details: 300 },
  });
  const drafts: VisionDraft[] = [];
  const r = await scanVision(file(), shop, [], ai, {
    onDraft: (d) => drafts.push(d),
  });
  expect(drafts.map((d) => d.doc.pending)).toEqual([DETAIL_KEYS]);
  expect(drafts[0].doc.seller.address).toEqual({ value: null, confidence: 0 });
  expect(drafts[0].doc.seller.name.value).toBe(truth.seller.name);
  expect(r.doc?.seller.address.value).toBe(truth.seller.address);
  expect(r.doc?.checks.every((c) => c.ok)).toBe(true);
});

it("OPENAI_VISION_FAST_MODEL is used only for classification and crop reads", async () => {
  const { ai, seen } = fakeVision({
    doc: rawDoc(true),
    handwritten: true,
    fastModel: "fast",
  });
  await scanVision(file(), shop, [], ai);
  for (const s of seen)
    expect([s.name, s.model]).toEqual([
      s.name,
      s.name === "classification" || s.name === "isolated_cell"
        ? "fast"
        : "fake",
    ]);
});

it("vòng 16: classify misses handwriting → cell locate already started in parallel, not after the full read", async () => {
  // Classification (low detail) says printed; the full read says handwritten.
  const { ai, seen } = fakeVision({
    doc: rawDoc(true),
    handwritten: false,
    delay: {
      classification: 5,
      document_summary: 200,
      document_details: 200,
      money_regions: 150,
    },
  });
  const t0 = Date.now();
  const r = await scanVision(file(), shop, [], ai);
  const order = seen.map((s) => s.name);
  // money_regions is requested before either full-read half has returned (they take 200 ms).
  expect(order.indexOf("money_regions")).toBeLessThan(
    order.indexOf("isolated_cell"),
  );
  expect(order.slice(0, 4).sort()).toEqual([
    "classification",
    "document_details",
    "document_summary",
    "money_regions",
  ]);
  expect(count(seen, "money_regions")).toBe(1);
  // Serial would be ≥ 200 (read) + 150 (locate) + crops; parallel finishes well under that.
  expect(Date.now() - t0).toBeLessThan(330);
  expect(r.doc?.handwritten).toBe(true);
});
