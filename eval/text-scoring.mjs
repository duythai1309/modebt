// Round 12 Track C: pure helpers to grade text answers against ledger facts.
// Every number an answer states must come from the ledger facts (or a sum/difference of two of them).
import { norm } from "./scoring.mjs";

const UNIT = {
  tỷ: 1e9,
  tỉ: 1e9,
  triệu: 1e6,
  tr: 1e6,
  nghìn: 1e3,
  ngàn: 1e3,
  k: 1e3,
};
const TOKEN =
  /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?!\d)|(\d+(?:[.,]\d+)*)\s*(tỷ|tỉ|triệu|tr|nghìn|ngàn|k)(?![\p{L}\d])(\s*rưỡi)?|(\d+(?:[.,]\d+)*)\s*(%|(?:đồng|vnđ|vnd|đ|₫)(?![\p{L}]))?/giu;

const plain = (s) =>
  /^\d{1,3}(?:[.,]\d{3})+$/.test(s)
    ? Number(s.replace(/[.,]/g, ""))
    : Number(s.replace(",", "."));

/** Numbers stated in a Vietnamese sentence: money (VND), dates (d/m), percents, plain counts. */
export function extractNumbers(text) {
  const out = [];
  const clean = String(text)
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/(?<!\d)0\d{9}(?!\d)/g, " PHONE ");
  for (const m of clean.matchAll(TOKEN)) {
    if (m[1] !== undefined) {
      out.push({ kind: "date", day: +m[1], month: +m[2], raw: m[0] });
    } else if (m[4] !== undefined) {
      const thousands = /^\d{1,3}(?:\.\d{3})+$/.test(m[4]);
      let value = thousands
        ? plain(m[4])
        : Number(m[4].replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", "."));
      value *= UNIT[m[5].toLowerCase()];
      if (m[6]) value += UNIT[m[5].toLowerCase()] / 2;
      out.push({
        kind: "money",
        value: Math.round(value),
        approx: /[.,]/.test(m[4]) && !/^\d{1,3}(?:\.\d{3})+$/.test(m[4]),
        raw: m[0].trim(),
      });
    } else if (m[7] !== undefined) {
      const value = plain(m[7]);
      const unit = (m[8] ?? "").toLowerCase();
      if (unit === "%") out.push({ kind: "percent", value, raw: m[0].trim() });
      else if (unit || value >= 1000)
        out.push({ kind: "money", value, raw: m[0].trim() });
      else out.push({ kind: "count", value, raw: m[0].trim() });
    }
  }
  return out;
}

/** Collects every number (and every number written inside strings) from fact JSON. */
export function harvest(facts) {
  const numbers = new Set(),
    dates = new Set();
  const addDate = (iso) => {
    const [, m, d] = iso.split("-").map(Number);
    if (m && d) dates.add(d + "/" + m);
  };
  const walk = (v) => {
    if (typeof v === "number" && Number.isFinite(v)) numbers.add(v);
    else if (typeof v === "string") {
      for (const iso of v.match(/\d{4}-\d{2}-\d{2}/g) ?? []) addDate(iso);
      for (const n of extractNumbers(v.replace(/\d{4}-\d{2}-\d{2}\S*/g, " ")))
        if (n.kind === "date") dates.add(n.day + "/" + n.month);
        else numbers.add(n.value);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(facts);
  const money = [...numbers].filter((n) => Math.abs(n) >= 1000);
  const derived = new Set(numbers);
  for (const a of money)
    for (const b of money) {
      derived.add(a + b);
      derived.add(Math.abs(a - b));
    }
  for (const n of numbers) {
    derived.add(Math.abs(n));
    if (n > 0 && n <= 1) derived.add(Math.round(n * 100));
    if (n > 0 && n < 100) derived.add(Math.round(n));
  }
  return { numbers: derived, dates };
}

const close = (allowed, v, approx) => {
  if (allowed.has(v)) return true;
  if (!approx) return false;
  for (const a of allowed)
    if (a >= 1000 && Math.abs(a - v) <= Math.max(50_000, a * 0.05)) return true;
  return false;
};

/** Numbers in `text` not backed by the facts. Counts ≤ 31 that look like day counts are allowed when listed in extraCounts. */
export function unbackedNumbers(text, allowed, extraCounts = []) {
  const counts = new Set([...extraCounts, 1, 2, 3, 7, 14, 30]);
  return extractNumbers(text).filter((n) => {
    if (n.kind === "date") return !allowed.dates.has(n.day + "/" + n.month);
    if (n.kind === "money") return !close(allowed.numbers, n.value, n.approx);
    if (n.kind === "percent")
      return ![...allowed.numbers].some((a) => Math.abs(a - n.value) <= 1);
    return !(counts.has(n.value) || allowed.numbers.has(n.value));
  });
}

/** Does `text` state this VND amount in any common way (1.000.000đ, 1 triệu, 1tr, 1000k…)? */
export function mentionsAmount(text, amount) {
  return extractNumbers(text).some(
    (n) =>
      n.kind === "money" &&
      (n.value === amount ||
        (n.approx && Math.abs(n.value - amount) <= amount * 0.05)),
  );
}

export const has = (text, words) =>
  words.some((w) => norm(text).includes(norm(w)));
export const forbiddenNo = (text) => /(?<!\p{L})nợ(?!\p{L})/iu.test(text);
