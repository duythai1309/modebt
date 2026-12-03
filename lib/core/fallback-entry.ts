import { spokenAmount } from "./voice-text";
import type { ParsedEntry } from "../contracts";
import { normalizeVi, parseAmountVi } from "./vi";
import { calendarToday } from "./calendar";
export function fallbackParse(text: string, now = new Date()): ParsedEntry {
  const words = text.trim().split(/\s+/);
  const normalizedText = normalizeVi(text);
  const supplier = /\b(nhap|lay hang cua|tra (dai ly|nha cung cap))\b/.test(
    normalizedText,
  );
  if (supplier) {
    const marker = /(?:cua\s+)?(?:dai ly|nha cung cap)\s+/.exec(normalizedText);
    const rest = marker ? text.slice(marker.index + marker[0].length) : "";
    const name = rest.split(/\s+\d/)[0].trim() || null;
    const relative = /hen\s+(\d+)\s+ngay/.exec(normalizedText);
    const kind = /^tra\b/.test(normalizedText) ? "payout" : "purchase";
    return {
      customerName: name,
      kind,
      items: [],
      amount: spokenAmount(text) ?? parseAmountVi(text),
      confidence: 0.3,
      ...(kind === "purchase" && relative
        ? {
            dueDate: calendarToday(
              new Date(now.getTime() + Number(relative[1]) * 86400000),
            ),
          }
        : {}),
    };
  }
  const normalized = words.map(normalizeVi);
  const index = normalized.findIndex(
    (w, i) =>
      (w === "da" && normalized[i + 1] === "tra") ||
      (["no", "lay", "mua", "tra", "gui", "chuyen", "thanh"].includes(w) &&
        (w !== "tra" || /^(tra|trả)$/i.test(words[i]))),
  );
  // The first verb decides the direction: "Ngọc lấy 2 thùng mì 250k, cuối tuần trả" is a
  // credit sale; the trailing "trả" is only the promised pay-back time.
  const verb = index >= 0 ? normalized[index] : "";
  const kind =
    ["lay", "mua", "no"].includes(verb) &&
    !/\bda (tra|thanh toan|gui|chuyen)\b/.test(normalizedText)
      ? "credit"
      : /\b(tra|da tra|gui tien|chuyen khoan|thanh toan)\b/.test(
            normalizeVi(words.slice(Math.max(0, index)).join(" ")),
          )
        ? "payment"
        : "credit";
  return {
    customerName: index > 0 ? words.slice(0, index).join(" ") : null,
    kind,
    items: [],
    amount: spokenAmount(text) ?? parseAmountVi(text),
    confidence: 0.3,
  };
}
