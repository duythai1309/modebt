// Round 12: post-check for AI wording. Every amount, date and percent the model writes must
// come from the data we sent it (or be a sum/difference of two of those amounts).
const UNIT: Record<string, number> = {
  tỷ: 1e9,
  tỉ: 1e9,
  triệu: 1e6,
  tr: 1e6,
  nghìn: 1e3,
  ngàn: 1e3,
  k: 1e3,
};
const TOKEN =
  /(\d{1,2})\/(\d{1,2})(?:\/\d{4})?(?!\d)|(\d+(?:[.,]\d+)*)\s*(tỷ|tỉ|triệu|tr|nghìn|ngàn|k)(?![\p{L}\d])(\s*rưỡi)?|(\d+(?:[.,]\d+)*)\s*(%|(?:đồng|vnđ|vnd|đ|₫)(?![\p{L}]))?/giu;
const thousands = /^\d{1,3}(?:[.,]\d{3})+$/;

export type Stated =
  | { kind: "date"; day: number; month: number }
  | { kind: "money"; value: number; approx: boolean }
  | { kind: "percent"; value: number }
  | { kind: "count"; value: number };

export function statedNumbers(text: string): Stated[] {
  const out: Stated[] = [];
  const clean = text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\d{4}-\d{2}-\d{2}/g, (iso) => +iso.slice(8) + "/" + +iso.slice(5, 7));
  for (const m of clean.matchAll(TOKEN)) {
    if (m[1] !== undefined)
      out.push({ kind: "date", day: +m[1], month: +m[2] });
    else if (m[3] !== undefined) {
      const raw = m[3];
      const base = thousands.test(raw)
        ? Number(raw.replace(/[.,]/g, ""))
        : Number(raw.replace(",", "."));
      const unit = UNIT[m[4].toLowerCase()];
      out.push({
        kind: "money",
        value: Math.round(base * unit + (m[5] ? unit / 2 : 0)),
        approx: /[.,]/.test(raw) && !thousands.test(raw),
      });
    } else if (m[6] !== undefined) {
      const raw = m[6];
      const value = thousands.test(raw)
        ? Number(raw.replace(/[.,]/g, ""))
        : Number(raw.replace(",", "."));
      if (m[7] === "%") out.push({ kind: "percent", value });
      else if (m[7] || value >= 1000)
        out.push({ kind: "money", value, approx: false });
      else out.push({ kind: "count", value });
    }
  }
  return out;
}

export type Allowed = { numbers: Set<number>; dates: Set<string> };
/** Every number in the data (also numbers written inside strings), plus pairwise sums/differences. */
export function allowedNumbers(...data: unknown[]): Allowed {
  const numbers = new Set<number>(),
    dates = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === "number" && Number.isFinite(v)) numbers.add(v);
    else if (typeof v === "string")
      for (const n of statedNumbers(v))
        if (n.kind === "date") dates.add(n.day + "/" + n.month);
        else numbers.add(n.value);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  data.forEach(walk);
  const money = [...numbers].filter((n) => Math.abs(n) >= 1000).slice(0, 400);
  for (const a of money)
    for (const b of money) {
      numbers.add(a + b);
      numbers.add(Math.abs(a - b));
    }
  for (const n of [...numbers]) {
    numbers.add(Math.abs(n));
    if (n > 0 && n <= 1) numbers.add(Math.round(n * 100));
  }
  return { numbers, dates };
}

/** Numbers in `text` that the data does not back. Small counts (days, people) are not checked. */
export function unbacked(text: string, allowed: Allowed): Stated[] {
  return statedNumbers(text).filter((n) => {
    if (n.kind === "date") return !allowed.dates.has(n.day + "/" + n.month);
    if (n.kind === "percent")
      return ![...allowed.numbers].some((a) => Math.abs(a - n.value) <= 1);
    if (n.kind === "count") return false;
    if (allowed.numbers.has(n.value)) return false;
    if (!n.approx) return true;
    for (const a of allowed.numbers)
      if (a >= 1000 && Math.abs(a - n.value) <= Math.max(50_000, a * 0.05))
        return false;
    return true;
  });
}
