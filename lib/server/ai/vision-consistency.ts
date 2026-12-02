import type { ScanDoc } from "@/lib/contracts";
import { vnNumberWords } from "@/lib/core/vn-number-words";
import { formatVnd } from "@/lib/core/format";
export type MoneyDoc = Pick<
  ScanDoc,
  | "items"
  | "subtotal"
  | "nonTaxable"
  | "vatRate"
  | "vatAmount"
  | "total"
  | "totalInWords"
>;
export const moneyFields = [
  "subtotal",
  "nonTaxable",
  "vatAmount",
  "total",
] as const;
export function moneyCells(doc: MoneyDoc) {
  return [
    ...doc.items.map((item, i) => ({
      key: `items.${i}.amount`,
      label: `Thành tiền dòng ${i + 1}`,
      value: item.amount,
      confidence: item.confidence,
      set: (v: number | null) => {
        item.amount = v;
      },
      lower: () => {
        item.confidence = Math.min(item.confidence, 0.4);
      },
    })),
    ...moneyFields.map((key) => ({
      key,
      label: {
        subtotal: "Tiền hàng",
        nonTaxable: "Không chịu thuế",
        vatAmount: "Tiền thuế",
        total: "Tổng tiền",
      }[key],
      value: doc[key].value,
      confidence: doc[key].confidence,
      set: (v: number | null) => {
        doc[key].value = v;
      },
      lower: () => {
        doc[key].confidence = Math.min(doc[key].confidence, 0.4);
      },
    })),
  ];
}
export function readDigits(text: string | null): number | null {
  if (text === null || !/^\s*\d[\d.,\s]*(?:đ|đồng|VND)?\s*$/iu.test(text))
    return null;
  const n = Number(text.replace(/[^\d]/g, ""));
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
export function voteNumber(original: number | null, reads: (string | null)[]) {
  const values = reads.map(readDigits);
  const counts = new Map<number, number>();
  for (const n of [original, ...values])
    if (n !== null) counts.set(n, (counts.get(n) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  const selected =
    ranked[0]?.[1] > 1 && ranked[0]?.[1] > (ranked[1]?.[1] ?? 0)
      ? ranked[0][0]
      : original;
  return {
    value: selected,
    disagreement: values.some((n) => n === null || n !== original),
    alternatives: [
      ...new Set([original, ...values].filter((n): n is number => n !== null)),
    ],
  };
}
export function voteCells(
  doc: MoneyDoc,
  isolated: Map<string, string | null | (string | null)[]>,
): string[] {
  const warnings: string[] = [];
  for (const cell of moneyCells(doc)) {
    if (!isolated.has(cell.key)) continue;
    const observed = isolated.get(cell.key)!;
    const reads = Array.isArray(observed) ? observed : [observed];
    const vote = voteNumber(cell.value, reads);
    if (vote.disagreement) {
      cell.lower();
      warnings.push(
        cell.label +
          " đọc được " +
          vote.alternatives.map(formatVnd).join(" hoặc ") +
          " — kiểm tra ảnh.",
      );
    }
    cell.set(vote.value);
  }
  if (isolated.has("totalInWords")) {
    const input = isolated.get("totalInWords")!;
    const reads = Array.isArray(input) ? input : [input];
    const original = doc.totalInWords.value;
    const options = [original, ...reads],
      values = options.map((s) => vnNumberWords(s ?? ""));
    const counts = new Map<number, number>();
    values.forEach((v) => {
      if (v !== null) counts.set(v, (counts.get(v) ?? 0) + 1);
    });
    const ranked = [...counts].sort((a, b) => b[1] - a[1]);
    if (values.slice(1).some((v) => v === null || v !== values[0])) {
      warnings.push(
        "Bằng chữ đọc được " +
          [...new Set(options.filter(Boolean))]
            .map((s) => "“" + s + "”")
            .join(" hoặc ") +
          " — kiểm tra ảnh.",
      );
      doc.totalInWords.confidence = Math.min(doc.totalInWords.confidence, 0.4);
      doc.total.confidence = Math.min(doc.total.confidence, 0.4);
    }
    if (ranked[0]?.[1] > 1 && ranked[0][1] > (ranked[1]?.[1] ?? 0)) {
      doc.totalInWords.value = options[values.indexOf(ranked[0][0])];
    }
  }
  return warnings;
}
const alternatives: Record<string, string> = {
  "0": "6",
  "1": "74",
  "2": "7",
  "3": "8",
  "4": "91",
  "5": "6",
  "6": "50",
  "7": "12",
  "8": "3",
  "9": "4",
};
function numberWords(n: number): string {
  const units = [
    "không",
    "một",
    "hai",
    "ba",
    "bốn",
    "năm",
    "sáu",
    "bảy",
    "tám",
    "chín",
  ];
  function group(v: number, padded: boolean): string {
    const hundreds = Math.floor(v / 100),
      tens = Math.floor(v / 10) % 10,
      ones = v % 10,
      words: string[] = [];
    if (hundreds || padded) words.push(units[hundreds], "trăm");
    if (tens > 1) words.push(units[tens], "mươi");
    else if (tens === 1) words.push("mười");
    else if (ones && (hundreds || padded)) words.push("linh");
    if (ones)
      words.push(
        ones === 1 && tens > 1
          ? "mốt"
          : ones === 5 && tens > 0
            ? "lăm"
            : units[ones],
      );
    return words.join(" ");
  }
  if (n === 0) return "không đồng";
  const parts: string[] = [];
  for (const [scale, name] of [
    [1e9, "tỷ"],
    [1e6, "triệu"],
    [1e3, "nghìn"],
    [1, ""],
  ] as const) {
    const chunk = Math.floor(n / scale);
    n %= scale;
    if (chunk) parts.push(group(chunk, parts.length > 0 && chunk < 100), name);
  }
  return parts.filter(Boolean).join(" ") + " đồng";
}
/** Bounded search over one or two glyph substitutions. Every numeric constraint must exist.
 * Count all solutions, including ones requiring two edits when a one-edit solution exists. */
export function solveDigitConfusions(doc: MoneyDoc): string[] {
  const cells = moneyCells(doc),
    words = vnNumberWords(doc.totalInWords.value ?? "");
  if (
    words === null ||
    doc.subtotal.value === null ||
    doc.vatRate.value === null ||
    doc.vatAmount.value === null ||
    doc.total.value === null ||
    !doc.items.length ||
    doc.items.some((i) => i.amount === null) ||
    cells.length > 24
  )
    return [];
  const values = [...cells.map((c) => c.value ?? 0), words],
    count = doc.items.length,
    sub = count,
    nt = count + 1,
    vat = count + 2,
    total = count + 3,
    word = count + 4;
  const valid = () =>
    values.slice(0, count).reduce((a, b) => a + b, 0) ===
      values[sub] + values[nt] &&
    Math.abs(Math.round(values[sub] * doc.vatRate.value!) - values[vat]) <=
      Math.max(1, count) &&
    values[sub] + values[nt] + values[vat] === values[total] &&
    values[total] === values[word];
  if (valid()) return [];
  type Edit = { index: number; position: number; digit: string };
  const edits: Edit[] = [];
  values.forEach((v, index) => {
    if (index < cells.length && cells[index].value === null) return;
    [...String(v)].forEach((d, position) => {
      for (const digit of alternatives[d] ?? "") {
        if (position === 0 && digit === "0" && String(v).length > 1) continue;
        edits.push({ index, position, digit });
      }
    });
  });
  const apply = (e: Edit) => {
    const s = String(values[e.index]).split("");
    s[e.position] = e.digit;
    values[e.index] = Number(s.join(""));
  };
  const solutions = new Map<string, number[]>();
  for (let i = 0; i < edits.length; i++) {
    const first = edits[i],
      old = values[first.index];
    apply(first);
    if (valid()) solutions.set(JSON.stringify(values), [...values]);
    for (let j = i + 1; j < edits.length && solutions.size < 2; j++) {
      const second = edits[j];
      if (first.index === second.index && first.position === second.position)
        continue;
      const previous = values[second.index];
      apply(second);
      if (valid()) solutions.set(JSON.stringify(values), [...values]);
      values[second.index] = previous;
    }
    values[first.index] = old;
    if (solutions.size > 1) return [];
  }
  if (solutions.size !== 1) return [];
  const solution = [...solutions.values()][0],
    notes: string[] = [];
  for (let i = 0; i < cells.length; i++)
    if (solution[i] !== cells[i].value) {
      notes.push(
        "Đã sửa " +
          cells[i].label.toLowerCase() +
          ": " +
          formatVnd(cells[i].value!) +
          " → " +
          formatVnd(solution[i]) +
          " (nghiệm đối chiếu duy nhất).",
      );
      cells[i].set(solution[i]);
      cells[i].lower();
    }
  if (solution[word] !== words) {
    notes.push(
      "Đã sửa cách đọc bằng chữ: " +
        formatVnd(words) +
        " → " +
        formatVnd(solution[word]) +
        " (nghiệm đối chiếu duy nhất).",
    );
    doc.totalInWords.value = numberWords(solution[word]);
    doc.totalInWords.confidence = Math.min(doc.totalInWords.confidence, 0.4);
  }
  return notes;
}
