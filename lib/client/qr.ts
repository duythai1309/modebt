export function qrField(payload: string, wanted: string): string | null {
  let i = 0;
  while (i + 4 <= payload.length) {
    const tag = payload.slice(i, i + 2);
    const digits = payload.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(digits)) return null;
    const length = Number(digits);
    if (i + 4 + length > payload.length) return null;
    const value = payload.slice(i + 4, i + 4 + length);
    if (tag === wanted) return value;
    i += 4 + length;
  }
  return null;
}
export const qrMemo = (payload: string) =>
  qrField(qrField(payload, "62") ?? "", "08");
