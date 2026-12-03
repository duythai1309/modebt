import type {
  CustomerSummary,
  EntryKind,
  ParseEntryResponse,
} from "@/lib/contracts";
import { normalizeVi } from "@/lib/core/vi";

export const ENTRY_SHEETS = {
  credit: {
    title: "Khách mua chịu",
    amount: "Số tiền mua chịu",
    confirm: "Ghi khách mua chịu",
    preview: "Còn phải thu",
    role: "customer",
  },
  payment: {
    title: "Khách trả nợ",
    amount: "Số tiền nhận",
    confirm: "Xác nhận đã nhận tiền",
    preview: "Còn phải thu",
    role: "customer",
  },
  purchase: {
    title: "Nhập hàng trả sau",
    amount: "Số tiền nhập hàng",
    confirm: "Ghi nhập hàng trả sau",
    preview: "Còn phải trả",
    role: "supplier",
  },
  payout: {
    title: "Đã trả nhà cung cấp",
    amount: "Số tiền đã trả",
    confirm: "Xác nhận đã trả",
    preview: "Còn phải trả",
    role: "supplier",
  },
} as const;
export const ENTRY_CHOICES = ["credit", "payment", "purchase"] as const;

/** Prepare fields only. Never creates a party or writes an entry. */
export function voiceEntryDraft(
  kind: EntryKind,
  result: ParseEntryResponse,
  parties: CustomerSummary[],
  currentPartyId = "",
) {
  if (result.parsed.kind !== kind)
    return {
      ok: false as const,
      error: `Câu vừa nói là “${ENTRY_SHEETS[result.parsed.kind].title}”. Bạn đang ở màn “${ENTRY_SHEETS[kind].title}”. Bạn nói lại đúng loại, hoặc đóng để chọn màn phù hợp nhé.`,
    };
  const available = parties.filter((p) => p.role === ENTRY_SHEETS[kind].role);
  const name = result.parsed.customerName?.trim() ?? "";
  const exact = name
    ? available.filter((p) => normalizeVi(p.name) === normalizeVi(name))
    : [];
  const candidates = result.candidates.flatMap((c) =>
    available.filter((p) => p.id === c.id),
  );
  const match =
    exact.length === 1
      ? exact[0]
      : exact.length > 1
        ? undefined
        : candidates.length === 1
          ? candidates[0]
          : !name
            ? available.find((p) => p.id === currentPartyId)
            : undefined;
  const warnings = [...result.warnings];
  if (result.parsed.confidence < 0.6)
    warnings.push(
      "Câu vừa nghe chưa rõ. Bạn kiểm tra tên và số tiền trước khi lưu nhé.",
    );
  if (!match)
    warnings.push(
      candidates.length > 1 || exact.length > 1
        ? "Có nhiều tên gần giống. Bạn chọn đúng tên trong sổ nhé."
        : "Bạn chọn hoặc thêm tên vào sổ trước khi lưu nhé.",
    );
  if (result.parsed.amount === null)
    warnings.push("Chưa nghe rõ số tiền. Bạn nhập số tiền trước khi lưu nhé.");
  return {
    ok: true as const,
    partyId: match?.id ?? "",
    newPartyName: !match && !candidates.length && !exact.length ? name : "",
    amount: result.parsed.amount,
    items: result.parsed.items,
    dueDate: kind === "purchase" ? (result.parsed.dueDate ?? null) : null,
    warnings,
  };
}
