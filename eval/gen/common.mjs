// Independent fixture writer: do not derive expected amounts from the OCR/parser under test.
const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
function group(n, full = false) {
  const h = Math.floor(n / 100), t = Math.floor(n / 10) % 10, u = n % 10;
  const out = [];
  if (h || full) out.push(digits[h], "trăm");
  if (t > 1) out.push(digits[t], "mươi"); else if (t === 1) out.push("mười"); else if ((h || full) && u) out.push("lẻ");
  if (u) out.push(u === 1 && t > 1 ? "mốt" : u === 5 && t > 0 ? "lăm" : digits[u]);
  return out.join(" ");
}
export function words(n) {
  if (!Number.isSafeInteger(n) || n < 0 || n >= 1e12) throw new Error("Fixture amount out of range");
  if (!n) return "Không đồng";
  const groups = [], units = ["", "nghìn", "triệu", "tỷ"];
  for (let i = 0; n; i++, n = Math.floor(n / 1000)) groups.unshift({ n: n % 1000, i });
  const value = groups.filter(g => g.n).map((g, index) => `${group(g.n, index > 0 && g.n < 100)} ${units[g.i]}`.trim()).join(" ");
  return value[0].toUpperCase() + value.slice(1) + " đồng";
}
export const money = n => new Intl.NumberFormat("vi-VN").format(n);
export const REFERENCE_DATE = "2026-12-02";
