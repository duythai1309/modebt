import type {
  AskBuyResponse,
  CashDrawer,
  FinanceOffer,
  Profit,
} from "@/lib/contracts";
import { formatVnd } from "./format";
export type OfferContext = {
  cash: CashDrawer;
  profit: Profit;
  askBuy?: AskBuyResponse | null;
};
export function financeOffers({
  cash,
  profit,
  askBuy,
}: OfferContext): FinanceOffer[] {
  const offers: FinanceOffer[] = [];
  if (askBuy && askBuy.requestedAmount === null) return offers;
  const available = Math.max(0, cash.total - cash.dueWithin7Days);
  const purchase = askBuy?.requestedAmount;
  const shortfall =
    purchase != null
      ? Math.max(0, purchase - (askBuy?.suggestedAmount ?? available))
      : Math.max(0, cash.dueWithin7Days - cash.total);
  const cashIsShort =
    purchase != null ? purchase > available : cash.total < cash.dueWithin7Days;
  if (
    cashIsShort &&
    shortfall > 0 &&
    profit.profit !== null &&
    profit.profit > 0 &&
    shortfall <= 2 * profit.profit
  ) {
    offers.push({
      id: "paylater",
      provider: "MoMo",
      name: "Ví Trả Sau",
      amount: shortfall,
      headline:
        purchase != null
          ? `Cân nhắc trả sau phần ${formatVnd(shortfall)} để chia đợt thanh toán hàng`
          : `Cân nhắc trả sau khi thiếu ${formatVnd(shortfall)} cho lịch trả sắp tới`,
      reasons: [
        `Tiền đang có ${formatVnd(cash.total)}, cần giữ ${formatVnd(cash.dueWithin7Days)} trong 7 ngày.`,
        `Tiệm có lời tháng này ${formatVnd(profit.profit)}. Anh/chị kiểm tra khả năng trả trước khi quyết định.`,
      ],
      note: "Điều kiện do MoMo và đối tác quyết định. Chỉ dùng khi chắc trả đúng hạn.",
    });
  }
  if (askBuy === undefined || askBuy === null) {
    const idle =
      cash.total - cash.reserveForSuppliers - Math.ceil(cash.total / 5);
    if (idle >= 1000000) {
      const amount = Math.floor(idle / 100000) * 100000;
      offers.push({
        id: "savings",
        provider: "MoMo",
        name: "Túi Thần Tài",
        amount,
        headline: `Cân nhắc dành ${formatVnd(amount)} tiền nhàn rỗi vào Túi Thần Tài`,
        reasons: [
          `Đã giữ ${formatVnd(cash.reserveForSuppliers)} trả nhà cung cấp.`,
          `Giữ thêm ${formatVnd(Math.ceil(cash.total / 5))} làm vốn quay vòng từ tổng ${formatVnd(cash.total)}.`,
        ],
        note: "Điều kiện do MoMo và đối tác quyết định. Lợi suất do MoMo và đối tác công bố.",
      });
    }
  }
  return offers;
}
