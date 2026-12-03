import { normalizeVi, parseAmountVi } from "../shared/vi";
export { formatVnd } from "../shared/format";
export { normalizeVi };
export const labels = {
  credit: "Bán chịu",
  payment: "Khách trả nợ",
  purchase: "Nhập hàng trả sau",
  payout: "Trả nhà cung cấp",
} as const;
export function today(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(now);
}
export function addDays(days: number, now = new Date()) {
  return today(new Date(now.getTime() + days * 86400000));
}
export function day(iso: string) {
  const parts = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).formatToParts(new Date(iso.length === 10 ? iso + "T05:00:00Z" : iso));
  return `${parts.find((p) => p.type === "day")?.value}/${parts.find((p) => p.type === "month")?.value}`;
}
export function spokenAmount(text: string): number | null {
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
  const tokens = normalizeVi(text).split(/[^a-z]+/);
  let group: string[] = [];
  let found: number | null = null;
  const flush = () => {
    if (!group.some((t) => ["nghin", "ngan", "trieu", "ty"].includes(t))) {
      group = [];
      return;
    }
    let total = 0,
      n = 0,
      digit = 0;
    for (const t of group) {
      if (t in digits) digit = digits[t];
      else if (t === "muoi") {
        n += (digit || 1) * 10;
        digit = 0;
      } else if (t === "tram") {
        n += (digit || 1) * 100;
        digit = 0;
      } else if (["nghin", "ngan", "trieu", "ty"].includes(t)) {
        const scale = t === "trieu" ? 1000000 : t === "ty" ? 1000000000 : 1000;
        total += (n + digit) * scale;
        n = 0;
        digit = 0;
      }
    }
    const value = total + n + digit;
    if (value > 0 && value <= 10000000000) found = value;
    group = [];
  };
  for (const t of tokens) {
    if (
      t in digits ||
      ["muoi", "tram", "nghin", "ngan", "trieu", "ty", "linh", "le"].includes(t)
    )
      group.push(t);
    else flush();
  }
  flush();
  return found;
}
export function amount(text: string) {
  if (text.trim().startsWith("-")) return 0;
  if (/^\d+$/.test(text.trim())) {
    const n = Number(text);
    return Number.isSafeInteger(n) && n <= 10000000000 ? n : 0;
  }
  return parseAmountVi(text) ?? spokenAmount(text) ?? 0;
}
export function dueFromText(text: string, now = new Date()) {
  const n = normalizeVi(text).match(/hen\s+(\d+)\s+ngay/);
  return n ? addDays(Number(n[1]), now) : null;
}
export function reason(c: {
  risk: { reasons: { code: string; value: number }[] };
}) {
  const missed = c.risk.reasons.find(
    (r) => r.code === "missed_promises",
  )?.value;
  const days = c.risk.reasons.find((r) => r.code === "overdue_days")?.value;
  return missed
    ? `Lỡ hẹn ${missed} lần`
    : days
      ? `Chưa thu ${days} ngày`
      : "Chưa thu";
}

export function vndInput(text: string, label = "Số tiền") {
  const clean = normalizeVi(text)
    .replace(/\s*(?:dong|d)$/, "")
    .trim();
  const numeric = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(clean);
  const short = /^\d+(?:[.,]\d+)?\s*(?:k|nghin|ngan|tr|trieu)$/.test(clean);
  const n = numeric
    ? Number(clean.replaceAll(".", ""))
    : short
      ? amount(clean)
      : NaN;
  if (!Number.isSafeInteger(n) || n < 0 || n > 10000000000)
    throw new Error(
      `${label} phải là số tiền nguyên không âm, tối đa 10 tỷ đồng.`,
    );
  return n;
}
