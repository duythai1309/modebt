// Display helpers shared by server and client.
/** 85000 -> "85.000đ" */
export function formatVnd(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return sign + Math.abs(Math.round(amount)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "đ";
}

/** ISO -> "28/11" (same year) or "28/11/2025" */
export function formatDay(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return d.getFullYear() === now.getFullYear() ? `${dd}/${mm}` : `${dd}/${mm}/${d.getFullYear()}`;
}
