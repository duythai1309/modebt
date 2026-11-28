import { normalizeVi } from "./vi";
export function crc16(s: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(s)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++)
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
function tlv(id: string, value: string) {
  const length = new TextEncoder().encode(value).length;
  if (length > 99) throw new Error("Trường VietQR quá dài");
  return id + String(length).padStart(2, "0") + value;
}
export function vietqrPayload({
  bin,
  account,
  amount,
  memo,
}: {
  bin: string;
  account: string;
  amount?: number;
  memo?: string;
}): string {
  if (!/^\d{6}$/.test(bin) || !/^[0-9A-Za-z]{4,19}$/.test(account))
    throw new Error("Tài khoản VietQR không hợp lệ");
  if (amount !== undefined && (!Number.isSafeInteger(amount) || amount <= 0))
    throw new Error("Số tiền VietQR không hợp lệ");
  const note = memo
    ? normalizeVi(memo)
        .toUpperCase()
        .replace(/[^A-Z0-9 ]/g, "")
        .slice(0, 25)
        .trim()
    : "";
  const merchant =
    tlv("00", "A000000727") +
    tlv("01", tlv("00", bin) + tlv("01", account)) +
    tlv("02", "QRIBFTTA");
  const payload =
    tlv("00", "01") +
    tlv("01", amount === undefined ? "11" : "12") +
    tlv("38", merchant) +
    tlv("53", "704") +
    (amount === undefined ? "" : tlv("54", String(amount))) +
    tlv("58", "VN") +
    (note ? tlv("62", tlv("08", note)) : "") +
    "6304";
  return payload + crc16(payload);
}
export const BANKS = [
  { bin: "970436", short: "VCB", name: "Vietcombank" },
  { bin: "970415", short: "VietinBank", name: "VietinBank" },
  { bin: "970418", short: "BIDV", name: "BIDV" },
  { bin: "970405", short: "Agribank", name: "Agribank" },
  { bin: "970422", short: "MB", name: "MB" },
  { bin: "970407", short: "TCB", name: "Techcombank" },
  { bin: "970416", short: "ACB", name: "ACB" },
  { bin: "970432", short: "VPBank", name: "VPBank" },
  { bin: "970423", short: "TPBank", name: "TPBank" },
  { bin: "970403", short: "Sacombank", name: "Sacombank" },
  { bin: "970441", short: "VIB", name: "VIB" },
  { bin: "970437", short: "HDBank", name: "HDBank" },
];
