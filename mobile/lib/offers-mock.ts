import type {
  AskBuyResponse,
  CashDrawer,
  FinanceOffer,
  Profit,
} from "../shared/contracts";
import { formatVnd } from "./format";

// Mock-only counterpart of the deterministic round-5 contract rules.
export function mockFinanceOffers(
  cash: CashDrawer,
  profit: Profit,
  buy?: AskBuyResponse,
): FinanceOffer[] {
  if (!cash.updatedAt) return [];
  const offers: FinanceOffer[] = [];
  const available = Math.max(0, cash.total - cash.dueWithin7Days);
  const requested = buy?.requestedAmount ?? null;
  const short =
    buy && requested !== null
      ? Math.max(0, requested - (buy.suggestedAmount ?? available))
      : Math.max(0, cash.dueWithin7Days - cash.total);
  if (
    (!buy || requested !== null) &&
    (requested === null || requested > available) &&
    short > 0 &&
    profit.profit !== null &&
    profit.profit > 0 &&
    short <= 2 * profit.profit
  ) {
    offers.push({
      id: "paylater",
      provider: "MoMo",
      name: "Ví Trả Sau",
      headline:
        requested === null
          ? `Cân nhắc trả sau phần ${formatVnd(short)} cần trả hàng`
          : `Cân nhắc nhập ${formatVnd(requested)}, trả phần ${formatVnd(short)} sau`,
      reasons: [
        `Tiền đang có ${formatVnd(cash.total)}; cần giữ ${formatVnd(cash.dueWithin7Days)} trả nhà cung cấp trong 7 ngày.`,
        `Tháng này tiệm lời ${formatVnd(profit.profit)}. Phần cần cân nhắc là ${formatVnd(short)}.`,
      ],
      amount: short,
      note: "Điều kiện do MoMo và đối tác quyết định. Chỉ dùng khi chắc trả đúng hạn.",
    });
  }
  const buffer = cash.total * 0.2;
  const idle = cash.total - cash.reserveForSuppliers - buffer;
  if (idle >= 1000000) {
    const amount = Math.floor(idle / 100000) * 100000;
    offers.push({
      id: "savings",
      provider: "MoMo",
      name: "Túi Thần Tài",
      headline: `Cân nhắc dành ${formatVnd(amount)} tiền nhàn rỗi`,
      reasons: [
        `Tiền đang có ${formatVnd(cash.total)}, đã giữ ${formatVnd(cash.reserveForSuppliers)} trả nhà cung cấp.`,
        `Giữ thêm ${formatVnd(buffer)} làm vốn quay vòng trước khi cân nhắc phần tiền dư.`,
      ],
      amount,
      note: "Điều kiện do MoMo và đối tác quyết định. Lợi suất do MoMo và đối tác công bố.",
    });
  }
  return offers;
}
