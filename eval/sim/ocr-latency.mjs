#!/usr/bin/env node
// Round 15/15b OCR latency simulator — NO NETWORK, NO API KEYS. Results are PROJECTED, not measured.
//
//   node eval/sim/ocr-latency.mjs [--reps 5] [--scale 100] [--json out.json]
//        [--versions old=8e1d0f0,r15=a79d7d9,r15b=WORKTREE] [--cell-error 0.08] [--chars-per-token 3.5]
//
// Runs the real scanVision code of each version (git ref, or WORKTREE = current files) for every
// recorded eval image (latest eval/results ocr + ocr-hard runs = 81 cases) against a fake vision
// client that sleeps a sampled per-call latency. Outputs are synthesised from ground truth
// (eval/data/ocr*/<id>.json) with seeded misreads; misreads only change the call pattern.
//
// Latency model (fitted on the recorded runs; ASSUME = assumption, not measured):
//  - Every high-detail image call (full read, summary, items, book, locate, high classify):
//      latency = B + outputTokens / R      (× lognormal noise σ 0.12, ASSUME)
//    outputTokens = chars of the JSON the call returns (confidences included) / 3.5 (ASSUME,
//    `--chars-per-token`). B (prefill + image + reasoning) and R (output tokens/s) are fitted by least
//    squares on printed-invoice cases (old path: classify ‖ full read, so case time ≈ full read).
//    Split calls (summary / details) get the SAME B each (ASSUME: no prefill saving from the split);
//    their outputs are the summary / details halves of the case's synthetic full-read JSON.
//  - Crop read (low output): lognormal σ 0.30, median fitted so that median over handwritten invoices
//    of max(2N crop reads) = median(handwritten ms) − median(printed ms).
//  - Low-detail classify = crop-read median (ASSUME: both tiny low-detail calls). Detail "low" on
//    crops × 0.85 (ASSUME; `--low-factor 1` disables).
//  - Tail: a case is "stalled" with the recorded printed tail rate (cases ≥ 19 s); then all its
//    full/summary/items/book calls hit the 28 s deadline. Same cases stall in every version (ASSUME:
//    stalls are per request, not per call).
//  - Outputs: handwritten docs have one misread money cell with p=0.20, printed p=0.05; each isolated
//    read wrong with p=0.08 (`--cell-error`); 10% of handwritten cells have raw confidence 0.6. (ASSUME)
//  - Real wall time is scaled: 1 simulated second = --scale ms; local CPU (sharp crops on a small
//    stand-in image) is included.
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const REPS = Number(arg("reps", 5));
const SCALE = Number(arg("scale", 40)); // real ms per simulated second
const LOW = arg("low-factor", null);
const VERSIONS = Object.fromEntries(
  arg("versions", "old=8e1d0f0,r15=a79d7d9,r15b=WORKTREE")
    .split(",")
    .map((v) => v.split("=")),
);
const CPT = Number(arg("chars-per-token", 3.5));
const CELL_ERROR = Number(arg("cell-error", 0.08));
for (const k of ["OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_VISION_MODEL"]) delete process.env[k];

// ---------- recorded data ----------
const results = readdirSync(join(root, "eval/results"));
const latest = (suffix) =>
  results.filter((f) => f.endsWith("-" + suffix + ".json")).sort().at(-1);
const recorded = ["ocr", "ocr-hard"].flatMap((suite) => {
  const file = latest(suite);
  return JSON.parse(readFileSync(join(root, "eval/results", file), "utf8")).map((c) => ({
    ...c,
    dir: suite === "ocr" ? "ocr" : "ocr-hard",
    file,
  }));
});
const truthOf = (c) => JSON.parse(readFileSync(join(root, "eval/data", c.dir, c.id + ".json"), "utf8"));
const cases = recorded.map((c) => {
  const t = truthOf(c);
  return { id: c.id, ms: c.ms / 1000, calls: c.modelCalls ?? null, kind: t.kind, tags: t.tags, expect: t.expect };
});
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const pct = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
};
const hw = (c) => c.kind === "invoice" && (c.expect.handwritten || c.tags.includes("handwritten"));
const TAIL = 19; // s: recorded cases above this hit the 28 s deadline / retries
const printed = cases.filter((c) => c.kind === "invoice" && !hw(c));
const handInv = cases.filter(hw);

// ---------- RNG + distributions ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const logn = (r, med, sigma) => med * Math.exp(sigma * normal(r));

// ---------- synthetic outputs ----------
const f = (value, confidence) => ({ value: value ?? null, confidence });
function outputsFor(c, r) {
  if (c.kind === "book") {
    const fields = c.expect.map((_, i) => "lines." + i + ".amount");
    return {
      classification: { type: "book", handwritten: true },
      fields,
      truth: Object.fromEntries(c.expect.map((l, i) => [fields[i], String(l.amount)])),
      book: {
        lines: c.expect.map((l) => ({
          partyName: l.partyName,
          kind: l.kind === "payment" ? "payment" : "credit",
          amount: l.amount,
          date: l.date,
          confidence: 0.85,
        })),
      },
    };
  }
  const e = c.expect,
    handwritten = !!e.handwritten;
  const conf = () => (handwritten && r() < 0.1 ? 0.6 : handwritten ? 0.85 : 0.95);
  const party = (p = {}) =>
    Object.fromEntries(["name", "taxCode", "address", "phone", "bankAccount"].map((k) => [k, f(p[k], 0.9)]));
  const doc = {
    docType: e.docType ?? "other",
    ...Object.fromEntries(["formNo", "series", "invoiceNo", "issueDate", "paymentMethod"].map((k) => [k, f(e[k], 0.9)])),
    seller: party(e.seller),
    buyer: party(e.buyer),
    items: (e.items ?? []).map((i) => ({
      name: i.name,
      unit: i.unit ?? null,
      qty: i.qty ?? null,
      unitPrice: i.unitPrice ?? null,
      amount: i.amount ?? null,
      confidence: conf(),
      note: i.note ?? null,
    })),
    ...Object.fromEntries(
      ["subtotal", "nonTaxable", "vatRate", "vatAmount", "total", "totalInWords"].map((k) => [k, f(e[k], conf())]),
    ),
    handwritten,
  };
  const fields = [
    ...doc.items.map((_, i) => "items." + i + ".amount"),
    "subtotal",
    "nonTaxable",
    "vatAmount",
    "total",
    "totalInWords",
  ];
  const truth = Object.fromEntries(
    fields.map((k) => [
      k,
      k.startsWith("items.")
        ? (doc.items[+k.split(".")[1]].amount ?? null)
        : k === "totalInWords"
          ? (e.totalInWords ?? null)
          : (e[k] ?? null),
    ]).map(([k, v]) => [k, v === null ? null : String(v)]),
  );
  // One misread money cell in the full read (the isolated crop still sees the truth).
  if (r() < (handwritten ? 0.2 : 0.05)) {
    const money = fields.filter((k) => k !== "totalInWords" && truth[k] !== null && truth[k] !== "0");
    const k = money[Math.floor(r() * money.length)];
    if (k) {
      const wrong = Number(truth[k]) + 10 ** Math.floor(r() * 3) * 1000;
      if (k.startsWith("items.")) doc.items[+k.split(".")[1]].amount = wrong;
      else doc[k].value = wrong;
    }
  }
  return { classification: { type: doc.docType, handwritten }, fields, truth, doc };
}

// ---------- fit ----------
const tok = (o) => JSON.stringify(o).length / CPT;
const E = median(printed.filter((c) => c.ms < TAIL).map((c) => c.ms));
const TAIL_RATE = printed.filter((c) => c.ms >= TAIL).length / printed.length;
// Least squares ms = B + tokens / R over printed, non-tail cases (tokens of the combined doc).
const fitPts = printed
  .filter((c) => c.ms < TAIL)
  .map((c) => ({ x: tok(outputsFor(c, () => 0.99).doc), y: c.ms }));
const mx = fitPts.reduce((a, p) => a + p.x, 0) / fitPts.length,
  my = fitPts.reduce((a, p) => a + p.y, 0) / fitPts.length;
const slope =
  fitPts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / fitPts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
let R = 1 / slope,
  B = my - slope * mx,
  fitNote = "least squares";
if (!(R > 10 && R < 1000) || B < 1) {
  B = Math.max(1, B);
  R = median(fitPts.map((p) => p.x / Math.max(0.1, p.y - B)));
  fitNote = "clamped B ≥ 1 s, R = median";
}
const cropRound = median(handInv.filter((c) => c.ms < TAIL).map((c) => c.ms)) - E;
const cellsOf = (c) => Math.max(1, ((c.calls ?? 15) - 3) / 2);
function fitCrop() {
  const r = rng(7);
  const sim = (m) =>
    median(
      handInv.map((c) => {
        const n = 2 * cellsOf(c);
        const xs = Array.from({ length: 400 }, () => Math.max(...Array.from({ length: n }, () => logn(r, m, 0.3))));
        return median(xs);
      }),
    );
  let lo = 0.1,
    hi = cropRound;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (sim(m) > cropRound) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}
const CROP = fitCrop();
const LOW_CROP = LOW === null ? 0.85 : Number(LOW);
const fit = {
  fitNote,
  baseB: B,
  outputTokensPerSec: R,
  printedFullReadMedian: E,
  printedTokensMedian: median(fitPts.map((p) => p.x)),
  tailRate: TAIL_RATE,
  oldCropRound: cropRound,
  cropReadMedian: CROP,
  lowDetailCropFactor: LOW_CROP,
};

// ---------- code under test ----------
const jiti = createJiti(import.meta.url, { alias: { "@": root }, moduleCache: false });
const simDir = join(root, "eval/sim");
const tempFiles = [];
const fix = (src) =>
  src
    .replaceAll('from "./vision-crops"', `from "${join(root, "lib/server/ai/vision-crops")}"`)
    .replaceAll('from "./vision-consistency"', `from "${join(root, "lib/server/ai/vision-consistency")}"`)
    .replaceAll('from "../http"', `from "${join(root, "lib/server/http")}"`);
const versions = {};
for (const [label, ref] of Object.entries(VERSIONS)) {
  if (ref === "WORKTREE") {
    versions[label] = (await jiti.import(join(root, "lib/server/ai/vision.ts"))).scanVision;
    continue;
  }
  const file = join(simDir, ".old-vision-" + process.pid + "-" + label + ".ts");
  writeFileSync(
    file,
    "// generated by ocr-latency.mjs from " + ref + "; do not edit\n" +
      fix(execSync(`git show ${ref}:lib/server/ai/vision.ts`, { cwd: root, encoding: "utf8" })),
  );
  tempFiles.push(file);
  versions[label] = (await jiti.import(file)).scanVision;
}
const crops = await jiti.import(join(root, "lib/server/ai/vision-crops.ts"));
const sharp = (await import("sharp")).default;

// One small stand-in image; slot i has its own box, so a crop identifies its slot.
const W = 480,
  H = 360,
  SLOTS = 40;
const image = await sharp(
  Buffer.from(Array.from({ length: W * H * 3 }, (_, i) => (i * 7919 + (i >> 5) * 31) % 256)),
  { raw: { width: W, height: H, channels: 3 } },
)
  .png()
  .toBuffer();
const boxes = Array.from({ length: SLOTS }, (_, i) => ({
  x: 0.02 + (i % 5) * 0.19,
  y: 0.02 + Math.floor(i / 5) * 0.12,
  width: 0.17,
  height: 0.08,
}));
const slotOf = new Map();
{
  const prepared = await crops.prepareCropImage(image);
  for (const [i, box] of boxes.entries())
    for (const red of [true, false]) {
      // old code: 3× PNG crop (cropPreparedCell); new: cropForRead. Map both.
      slotOf.set("data:image/png;base64," + (await crops.cropPreparedCell(prepared, box, red)).toString("base64"), i);
      slotOf.set("data:image/png;base64," + (await crops.cropForRead(prepared, box, red)).png.toString("base64"), i);
    }
}

// Round 15b split of the full-read output: header + money vs item table + contact details.
const split = (doc) => {
  if (!doc) return { summary: {}, details: {} };
  const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  return {
    summary: {
      ...pick(doc, ["docType", "series", "invoiceNo", "issueDate", "subtotal", "nonTaxable", "vatRate", "vatAmount", "total", "totalInWords", "handwritten"]),
      seller: pick(doc.seller, ["name", "taxCode"]),
      buyer: pick(doc.buyer, ["name", "taxCode"]),
    },
    details: {
      ...pick(doc, ["formNo", "paymentMethod", "items"]),
      seller: pick(doc.seller, ["address", "phone", "bankAccount"]),
      buyer: pick(doc.buyer, ["address", "phone", "bankAccount"]),
    },
  };
};
// ---------- fake client ----------
class Aborted extends Error {}
function fakeClient(c, seed) {
  const r = rng(seed);
  const out = outputsFor(c, r);
  const sleep = (s, signal) =>
    new Promise((res, rej) => {
      const t = setTimeout(res, s * SCALE);
      signal?.addEventListener("abort", () => {
        clearTimeout(t);
        rej(new Aborted("aborted"));
      });
    });
  const stalled = rng(seed ^ 0x5bd1e995)() < TAIL_RATE; // same cases stall in every version
  const output = (name) =>
    name === "document"
      ? out.doc
      : name === "document_summary"
        ? split(out.doc).summary
        : name === "document_details"
          ? split(out.doc).details
          : name === "book"
            ? out.book
            : name === "money_regions"
              ? { bbox: out.fields.map((field, i) => ({ field, box: boxes[i % SLOTS] })) }
              : name === "classification"
                ? out.classification
                : { value: "0000000" };
  const latency = (name, detail) => {
    if (name === "isolated_cell") return logn(r, CROP, 0.3) * (detail === "low" ? LOW_CROP : 1);
    if (name === "classification" && detail === "low") return logn(r, CROP, 0.3) * LOW_CROP;
    if (stalled && (name.startsWith("document") || name === "book")) return 30;
    return (B + tok(output(name) ?? {}) / R) * Math.exp(0.12 * normal(r));
  };
  const start = performance.now();
  const create = async (params, options = {}) => {
    const name = params.text.format.name;
    const { image_url, detail } = params.input[0].content[0];
    const s = latency(name, detail);
    // The code's 28 s deadline is in real ms; enforce it in simulated seconds here instead.
    const timeoutS = Math.max(0, 28 - (performance.now() - start) / SCALE);
    await sleep(Math.min(s, timeoutS), options.signal);
    if (s > timeoutS) throw Object.assign(new Error("simulated timeout"), { status: 504 });
    let body;
    if (name === "classification") body = out.classification;
    else if (name.startsWith("document")) body = out.doc ?? { docType: "other" };
    else if (name === "book") body = out.book;
    else if (name === "money_regions") body = { bbox: out.fields.map((field, i) => ({ field, box: boxes[i % SLOTS] })) };
    else {
      const field = out.fields[slotOf.get(image_url)];
      const t = out.truth[field];
      body = { value: t !== null && r() < CELL_ERROR && field !== "totalInWords" ? String(Number(t) + 1000) : (t ?? null) };
    }
    return { output_text: JSON.stringify(body ?? null) };
  };
  return { model: "sim", client: { responses: { create } } };
}

// ---------- run ----------
async function runOne(version, c, seed) {
  const ai = fakeClient(c, seed);
  const file = new File([new Uint8Array(image)], c.id + ".png", { type: "image/png" });
  const t0 = performance.now();
  let draft = null;
  try {
    const res = await versions[version](file, { name: "Tạp hóa Phú Lộc" }, [], ai, {
      onDraft: () => (draft ??= performance.now() - t0),
    });
    const final = (performance.now() - t0) / SCALE;
    return { final, draft: draft === null ? final : draft / SCALE, calls: res.modelCalls, error: false };
  } catch {
    const final = (performance.now() - t0) / SCALE;
    return { final, draft: final, calls: null, error: true };
  }
}
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}
const jobs = [];
for (let rep = 0; rep < REPS; rep++)
  for (const [i, c] of cases.entries())
    for (const version of Object.keys(versions)) jobs.push({ version, c, seed: 1000 * rep + i });
const runs = await pool(jobs, Number(arg("concurrency", 4)), async (j) => ({ ...j, ...(await runOne(j.version, j.c, j.seed)) }));

const groupOf = (c) => (c.kind === "book" ? "book" : hw(c) ? "handwritten" : "printed");
const rows = [];
for (const group of ["all", "printed", "handwritten", "book"])
  for (const version of Object.keys(versions)) {
    const rs = runs.filter((x) => x.version === version && (group === "all" || groupOf(x.c) === group));
    const ok = rs.filter((x) => !x.error);
    rows.push({
      group,
      version,
      n: rs.length,
      draftP50: pct(rs.map((x) => x.draft), 50),
      draftP95: pct(rs.map((x) => x.draft), 95),
      finalP50: pct(rs.map((x) => x.final), 50),
      finalP95: pct(rs.map((x) => x.final), 95),
      callsPerImage: ok.reduce((a, x) => a + x.calls, 0) / Math.max(1, ok.length),
      errors: rs.length - ok.length,
    });
  }
const recordedRow = (group) => {
  const cs = cases.filter((c) => group === "all" || groupOf(c) === group);
  return { p50: pct(cs.map((c) => c.ms), 50), p95: pct(cs.map((c) => c.ms), 95) };
};
const s = (x) => x.toFixed(1) + " s";
console.log(
  "PROJECTED (simulated, no network) — " + cases.length + " eval images × " + REPS + " reps, versions " +
    JSON.stringify(VERSIONS) +
    ", scale " + SCALE + " ms/s, cell-error " + CELL_ERROR + (LOW === null ? "" : ", low-factor " + LOW),
);
console.log("Fitted latency model: " + JSON.stringify(fit, (k, v) => (typeof v === "number" ? +v.toFixed(2) : v)));
console.log("");
console.log("| group | version | recorded p50/p95 | draft p50 | draft p95 | final p50 | final p95 | calls/img | errors |");
console.log("|---|---|---|---|---|---|---|---|---|");
for (const r of rows) {
  const rec = recordedRow(r.group);
  console.log(
    `| ${r.group} | ${r.version} | ${r.version === Object.keys(versions)[0] ? s(rec.p50) + " / " + s(rec.p95) : ""} | ${s(r.draftP50)} | ${s(r.draftP95)} | ${s(r.finalP50)} | ${s(r.finalP95)} | ${r.callsPerImage.toFixed(1)} | ${r.errors} |`,
  );
}
const jsonOut = arg("json", null);
if (jsonOut) {
  mkdirSync(dirname(resolve(jsonOut)), { recursive: true });
  writeFileSync(
    resolve(jsonOut),
    JSON.stringify({ projected: true, reps: REPS, versions: VERSIONS, scale: SCALE, cellError: CELL_ERROR, fit, rows }, null, 2),
  );
}
for (const file of tempFiles) if (existsSync(file)) unlinkSync(file); // generated copies are temporary
