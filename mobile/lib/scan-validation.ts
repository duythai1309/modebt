import { ImportRequest, type ScanLine } from "../shared/contracts";
import { amount } from "./format";
export type ReviewLine = ScanLine & {
  selected: boolean;
  checked: boolean;
  amountText: string;
};
export function reviewLines(lines: ScanLine[]): ReviewLine[] {
  return lines.map((l) => ({
    ...l,
    selected: (l.amount ?? 0) > 0,
    checked: l.confidence >= 0.6,
    amountText: l.amount === null ? "" : String(l.amount),
  }));
}
export function validDay(s: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function importBody(lines: ReviewLine[]) {
  const selected = lines.filter((l) => l.selected);
  if (selected.some((l) => !l.checked))
    throw new Error("Bạn đối chiếu và xác nhận các dòng cần kiểm tra trước.");
  if (
    selected.some(
      (l) =>
        (l.date && !validDay(l.date)) || (l.dueDate && !validDay(l.dueDate)),
    )
  )
    throw new Error("Ngày chưa hợp lệ. Dùng YYYY-MM-DD.");
  const body = {
    lines: selected.map((l) => ({
      partyId: l.partyId,
      partyName: l.partyName,
      role: l.role,
      kind: l.kind,
      amount: amount(l.amountText),
      items: l.items,
      note: l.note,
      occurredAt: l.date
        ? new Date(l.date + "T12:00:00+07:00").toISOString()
        : undefined,
      dueDate: l.kind === "purchase" ? l.dueDate : undefined,
    })),
  };
  const parsed = ImportRequest.safeParse(body);
  if (!parsed.success)
    throw new Error("Chọn ít nhất một dòng, tên đối tác và số tiền lớn hơn 0.");
  return parsed.data;
}
