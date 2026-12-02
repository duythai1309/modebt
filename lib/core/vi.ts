export function normalizeVi(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
const honorifics = new Set([
  "anh",
  "chi",
  "co",
  "chu",
  "bac",
  "em",
  "ong",
  "ba",
  "di",
  "cau",
  "mo",
  // Vòng 16: cách gọi ngoài chợ ("Con Nhi", "Thằng Tí", "Bé Na", "Thím Sáu", "Chế Tư", "Má Hai").
  "con",
  "thang",
  "be",
  "cai",
  "thim",
  "duong",
  "che",
  "ma",
  "dua",
]);
export function stripHonorific(s: string): string {
  const words = s.trim().split(/\s+/);
  return words.length > 1 && honorifics.has(normalizeVi(words[0]))
    ? words.slice(1).join(" ")
    : s.trim();
}
export function matchCustomer<T extends { id: string; name: string }>(
  query: string,
  customers: T[],
  limit = 3,
): T[] {
  const q = normalizeVi(query);
  const bare = normalizeVi(stripHonorific(query));
  if (!q || limit <= 0) return [];
  return customers
    .map((customer, index) => {
      const name = normalizeVi(customer.name);
      const n = normalizeVi(stripHonorific(customer.name));
      const shared = bare
        .split(" ")
        .filter((w) => n.split(" ").includes(w)).length;
      const score =
        name === q
          ? 500
          : n === bare
            ? 400
            : n.startsWith(bare)
              ? 300
              : n.includes(bare)
                ? 200
                : shared;
      return { customer, score, index };
    })
    .filter((x) => x.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.customer.name.length - b.customer.name.length ||
        a.index - b.index,
    )
    .slice(0, Math.floor(limit))
    .map((x) => x.customer);
}
export function parseAmountVi(text: string): number | null {
  const s = normalizeVi(text);
  const hits: { index: number; value: number }[] = [];
  const units =
    /\b(\d+(?:[.,]\d+)*)\s*(ty|trieu|tr|nghin|ngan|k)(?![a-z])(?:\s*(ruoi)\b|\s*(\d{1,3})(?!\d))?/g;
  for (const m of s.matchAll(units)) {
    // Vòng 12: "2 triệu rưỡi" = 2.500.000, "1 tỷ" = 1.000.000.000.
    const unit =
      m[2] === "ty" ? 1e9 : m[2] === "tr" || m[2] === "trieu" ? 1e6 : 1e3;
    // "1.005 nghìn" is 1.005.000đ: a dot before exactly three digits groups thousands.
    const digits = /^\d{1,3}(?:\.\d{3})+$/.test(m[1])
      ? m[1].replace(/\./g, "")
      : m[1].replace(",", ".");
    const base = Number(digits) * unit;
    const tail = m[3]
      ? unit / 2
      : unit >= 1e6 && m[4]
        ? Number(m[4]) * 10 ** (Math.log10(unit) - m[4].length)
        : 0;
    hits.push({ index: m.index!, value: Math.round(base + tail) });
  }
  for (const m of s.matchAll(
    /\b(?:\d{1,3}(?:\.\d{3})+|\d{4,})(?:\s*(?:dong|d))?/g,
  )) {
    if (!hits.some((h) => h.index === m.index))
      hits.push({ index: m.index!, value: Number(m[0].replace(/[^\d]/g, "")) });
  }
  const first = hits.sort((a, b) => a.index - b.index)[0];
  return first &&
    Number.isSafeInteger(first.value) &&
    first.value <= 10_000_000_000
    ? first.value
    : null;
}
