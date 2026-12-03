/** Dòng chờ kiểu Moni: "<Chủ tiệm> chờ <Trợ lý> xíu nha..." — chữ gõ dần từng từ. */

/** Tên trợ lý đang hiện trong app (thanh tiêu đề /ai, persona server). */
export const ASSISTANT_NAME = "Modebt AI";

export type ThinkingWord = { text: string; bold?: boolean };

/** Khi nào 3 chấm đổi thành chữ, và khi nào đổi sang câu "chờ lâu". */
export const DOTS_MS = 1500;
export const LONG_WAIT_MS = 6000;

// Tên chủ tài khoản là tên tiệm/doanh nghiệp, không phải tên người.
const BUSINESS =
  /^(TAP HOA|CUA HANG|CONG TY|CTY|TNHH|HKD|HO KINH DOANH|QUAN|DAI LY|SHOP|NHA THUOC|SIEU THI|DNTN|TIEM)\b/;

/**
 * Tên gọi chủ tiệm lấy từ tên chủ tài khoản nhận tiền ("PHAM DUY THAI" → "Thai").
 * Không chắc là tên người thì trả null để dùng câu chung "Bạn chờ mình xíu nha...".
 */
export function ownerCallName(accountName: string | null | undefined) {
  const clean = (accountName ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  if (!clean || BUSINESS.test(clean)) return null;
  const words = clean.split(" ");
  if (words.length < 2 || words.length > 5) return null;
  if (!words.every((w) => /^\p{L}+$/u.test(w))) return null;
  const last = words.at(-1)!;
  return last.charAt(0) + last.slice(1).toLowerCase();
}

/** Các từ của dòng chờ; từ cuối luôn là "nha..." (gõ sau một nhịp nghỉ). */
export function thinkingWords(
  owner: string | null,
  long = false,
): ThinkingWord[] {
  if (long)
    return ["Mình", "đang", "xem", "sổ", "kỹ", "chút", "nha..."].map(
      (text) => ({
        text,
      }),
    );
  if (!owner)
    return ["Bạn", "chờ", "mình", "xíu", "nha..."].map((text) => ({ text }));
  return [
    { text: owner, bold: true },
    { text: "chờ" },
    { text: ASSISTANT_NAME, bold: true },
    { text: "xíu" },
    { text: "nha..." },
  ];
}

/** Thời điểm (ms, tính từ lúc bắt đầu gõ) hiện từ thứ i: đều nhau, nghỉ thêm trước từ cuối. */
export function wordDelay(i: number, count: number, step = 140, pause = 550) {
  return i * step + (i === count - 1 && i > 0 ? pause : 0);
}
