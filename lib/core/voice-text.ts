import { normalizeVi } from "./vi";
import { vnNumberWords } from "./vn-number-words";
export function spokenAmount(text: string): number | null {
  const normalized = normalizeVi(text);
  const mixed = normalized.match(
    /\b(\d+(?:[,.]\d+)?)\s*(trieu|tr|nghin|ngan|k)\s+ruoi\b/,
  );
  if (mixed)
    return (
      (Number(mixed[1].replace(",", ".")) + 0.5) *
      (mixed[2] === "trieu" || mixed[2] === "tr" ? 1000000 : 1000)
    );
  // Chợ nói "trăm rưỡi" (không có số đứng trước) nghĩa là 150.000đ.
  if (/(?:^|[^a-z0-9 ]|\s)(?:mot\s+)?tram ruoi\b/.test(normalized) &&
      !/\b(?:hai|ba|bon|tu|nam|sau|bay|tam|chin|\d+)\s+tram ruoi\b/.test(normalized))
    return 150000;
  const tokens =
    normalized.match(
      /\b(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|nghin|ngan|trieu|ty|ti|chan|linh|le|ruoi)\b(?:[ ,]+(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|nghin|ngan|trieu|ty|ti|chan|linh|le|ruoi)\b)*/g,
    ) ?? [];
  for (const phrase of tokens) {
    if (!/nghin|ngan|trieu|ty|ti|chuc/.test(phrase)) continue;
    const n = vnNumberWords(phrase);
    if (n !== null)
      return /chuc/.test(phrase) && !/(nghin|ngan|trieu|ty|ti)/.test(phrase)
        ? n * 1000
        : n;
  }
  return null;
}
export function correctVoiceNames(text: string, names: string[]): string {
  // Shared words alone never authorize changing a name. Correct accents/casing
  // only for an exact normalized span with a unique registry name.
  const groups = new Map<string, string[]>();
  for (const name of names) {
    const n = normalizeVi(name);
    groups.set(n, [...(groups.get(n) ?? []), name]);
  }
  let result = text;
  for (const [n, choices] of groups) {
    if (choices.length !== 1) continue;
    const words = result.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 2) {
      const end = i + n.split(" ").length * 2 - 1;
      if (normalizeVi(words.slice(i, end).join("")) === n) {
        words.splice(i, end - i, choices[0]);
        result = words.join("");
        break;
      }
    }
  }
  const tokens = result.split(/\s+/);
  const near = (a: string, b: string) => {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0,
      j = 0,
      edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        i++;
        j++;
        continue;
      }
      if (++edits > 1) return false;
      if (a.length >= b.length) i++;
      if (b.length >= a.length) j++;
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  };
  for (let i = 0; i < tokens.length; i++) {
    if (
      names.some(
        (name) =>
          normalizeVi(
            tokens.slice(i, i + name.split(/\s+/).length).join(" "),
          ) === normalizeVi(name),
      )
    )
      continue;
    const matches = names.filter((name) => {
      const words = name.split(/\s+/);
      if (words.length < 2 || i + words.length > tokens.length) return false;
      const original = normalizeVi(tokens.slice(i, i + words.length).join(" "));
      const target = normalizeVi(name);
      if (original === target) return false;
      if (near(original, target)) return true;
      // STT slips one sound per word ("nồng xanh" for "Đồng Xanh"); long distinctive names may
      // lose one word entirely ("lốp" for "nước" in a 7-word name). At least two words must match.
      const heard = original.split(" "),
        want = target.split(" ");
      let exact = 0,
        far = 0;
      for (let k = 0; k < want.length; k++)
        if (heard[k] === want[k]) exact++;
        else if (!near(heard[k], want[k])) far++;
      // 3+ word names: one exact word is enough when every other word is a one-sound slip
      // ("vào nồng xanh" → "Gạo Đồng Xanh").
      return (
        (exact >= 2 && (far === 0 || (far === 1 && want.length >= 5))) ||
        (exact >= 1 && far === 0 && want.length >= 3)
      );
    });
    if (matches.length === 1) {
      const count = matches[0].split(/\s+/).length;
      tokens.splice(i, count, ...matches[0].split(/\s+/));
      i += count - 1;
    }
  }
  return tokens.join(" ");
}

const NUM =
  /^(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|nghin|ngan|trieu|ty|ti|linh|le|ruoi)$/;
const STRUCT = /^(?:muoi|chuc|tram|nghin|ngan|trieu|ty|ti|ruoi)$/;
const PLAIN_DIGIT = /^(?:khong|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin)$/;
const UNIT_AFTER =
  /^(?:ngay|tuan|thang|thung|goi|chai|cai|bao|ket|lon|hop|kg|ky|can|lit)$/;
const SCALE: Record<string, number> = {
  tram: 100,
  nghin: 1000,
  ngan: 1000,
  trieu: 1e6,
  ty: 1e9,
  ti: 1e9,
};

function runValue(words: string[], money = false): number | null {
  let w = words;
  let half = 0;
  if (w.at(-1) === "ruoi") {
    const scale = [...w].reverse().find((x) => x in SCALE);
    if (!scale) return null;
    half = SCALE[scale] / 2;
    w = w.slice(0, -1);
  }
  const chucOnly = w.includes("chuc") && !w.some((x) => x in SCALE);
  const n = vnNumberWords(w.join(" "));
  if (n === null) return null;
  // Vòng 16: ngoài chợ "hai trăm (rưỡi)" không kèm đơn vị nghĩa là trăm nghìn.
  const tramOnly =
    money && w.includes("tram") && !w.some((x) => x in SCALE && x !== "tram");
  return chucOnly || tramOnly ? (n + half) * 1000 : n + half;
}

/**
 * Spoken numbers → digits so voice transcripts parse like typed text:
 * "sáu trăm nghìn" → "600.000", "một triệu rưỡi" → "1.500.000", "mười lăm ngày" → "15 ngày".
 * Lone digit words are kept (names like "chị Ba", "anh Nam") unless a unit follows ("ba ngày").
 * Trailing sentence punctuation is dropped so it never sticks to a name.
 */
export function digitizeVi(text: string): string {
  text = sttNumbers(text);
  const parts = text.split(/(\s+)/);
  const words = parts.filter((_, i) => i % 2 === 0);
  const norm = words.map((w) => normalizeVi(w).replace(/[.,!?…]+$/, ""));
  const out = [...words];
  let i = 0;
  while (i < norm.length) {
    if (!NUM.test(norm[i])) {
      i++;
      continue;
    }
    let j = i;
    while (
      j < norm.length &&
      NUM.test(norm[j]) &&
      (j === i || !/[.,!?…]$/.test(words[j - 1]))
    )
      j++;
    let start = i;
    // Two plain digits in a row ("anh Nam năm trăm") → the first belongs to the name.
    while (
      start + 1 < j &&
      PLAIN_DIGIT.test(norm[start]) &&
      PLAIN_DIGIT.test(norm[start + 1])
    )
      start++;
    const run = norm.slice(start, j);
    const structured = run.some((x) => STRUCT.test(x));
    const unitNext = j < norm.length && UNIT_AFTER.test(norm[j]);
    const value = structured || unitNext ? runValue(run, !unitNext) : null;
    if (value !== null && value > 0) {
      const trail = words[j - 1].match(/[.,!?…]+$/)?.[0] ?? "";
      const big = value >= 10000;
      out[start] =
        (big ? new Intl.NumberFormat("vi-VN").format(value) : String(value)) +
        trail;
      for (let k = start + 1; k < j; k++) out[k] = "";
    }
    i = j;
  }
  let k = 0;
  const joined = parts
    .map((p, idx) => (idx % 2 === 0 ? out[k++] : p))
    .join("")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
  return joined.replace(/[.!?…]+$/, "").trim();
}

/**
 * Number slips seen in real gpt-transcribe output (eval voice-hard):
 * "06 trăm nghìn" / "0600 nghìn" (stray leading zero), "6 trăm nghìn" (digit + spoken scale),
 * "bài chục nghìn" ("bảy" misheard). Only touches numbers followed by a money unit, so phone
 * numbers and names stay as they are.
 */
export function sttNumbers(text: string): string {
  return text
    .replace(/(?<![\d.,])0+(?=[1-9]\d{0,3}\s*(?:trăm|nghìn|ngàn|triệu|k)(?![\p{L}\d]))/giu, "")
    .replace(/(?<![\d.,])([1-9])\s+trăm(?=\s+(?:nghìn|ngàn)(?![\p{L}]))/giu, "$100")
    .replace(/(?<![\p{L}])bài(?=\s+(?:chục|mươi)\s+(?:nghìn|ngàn)(?![\p{L}]))/giu, "bảy");
}
