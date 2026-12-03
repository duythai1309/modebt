/** Demo sign-in: one Vietnamese mobile number = one account on every device. No OTP (BGK demo only). */
export const PHONE_EMAIL_DOMAIN = "phone.modebt.test";
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/[\s.\-()]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("84") && digits.length === 11) digits = `0${digits.slice(2)}`;
  return /^0[35789][0-9]{8}$/.test(digits) ? digits : null;
}
export const phoneEmail = (phone: string) => `sdt${phone}@${PHONE_EMAIL_DOMAIN}`;
export function phoneFromEmail(email?: string | null) {
  const match = email?.match(/^sdt(0[0-9]{9})@phone\.modebt\.test$/);
  return match ? match[1] : null;
}
export const formatPhone = (phone: string) =>
  `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`;
export type PhoneLoginResult = {
  /** upgrade = the ledger on this device now belongs to the number; existing = opened the number's ledger; new = new empty ledger; same = already signed in */
  mode: "upgrade" | "existing" | "new" | "same";
  phone: string;
  /** Only for bearer (native app) callers: verify with supabase.auth.verifyOtp({ token_hash, type: "email" }). */
  tokenHash?: string;
};
export function phoneLoginNotice(result: PhoneLoginResult) {
  const phone = formatPhone(result.phone);
  if (result.mode === "upgrade")
    return `Đã gắn sổ này với số ${phone}. Mở Modebt trên máy khác và nhập cùng số để xem chung sổ.`;
  if (result.mode === "existing")
    return `Đã mở sổ của số ${phone}.`;
  if (result.mode === "new") return `Đã tạo sổ mới cho số ${phone}.`;
  return `Bạn đang dùng sổ của số ${phone}.`;
}
export function safeLoginNext(value: string | null) {
  return value === "/so" ? "/so" : "/ai";
}
