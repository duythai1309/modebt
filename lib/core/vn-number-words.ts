import { normalizeVi } from "./vi";
const digits: Record<string, number> = {
  khong: 0,
  mot: 1,
  hai: 2,
  ba: 3,
  bon: 4,
  tu: 4,
  nam: 5,
  lam: 5,
  sau: 6,
  bay: 7,
  tam: 8,
  chin: 9,
};
export function vnNumberWords(text: string): number | null {
  const words = normalizeVi(text)
    .replace(/[.\/\s]+$/g, "")
    .replace(/[,.]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ");
  let total = 0,
    group = 0,
    last = 0,
    has = false,
    lastScale = Infinity;
  for (const w of words) {
    if (["dong", "chan", "linh", "le", "vnd"].includes(w)) continue;
    if (w in digits) {
      group += digits[w];
      last = digits[w];
      has = true;
      continue;
    }
    if (w === "muoi" || w === "chuc") {
      group += last ? last * 9 : 10;
      last = 0;
      has = true;
      continue;
    }
    if (w === "tram") {
      if (!has) return null;
      group += last * 99;
      last = 0;
      continue;
    }
    const scale = (
      {
        nghin: 1000,
        ngan: 1000,
        trieu: 1000000,
        ty: 1000000000,
        ti: 1000000000,
      } as Record<string, number>
    )[w];
    if (scale) {
      if (!has || scale >= lastScale) return null;
      total += group * scale;
      group = 0;
      last = 0;
      lastScale = scale;
      continue;
    }
    if (w === "ruoi") {
      if (lastScale === Infinity) return null;
      group += lastScale / 2;
      continue;
    }
    return null;
  }
  const result = total + group;
  return has && Number.isSafeInteger(result) && result >= 0 ? result : null;
}
