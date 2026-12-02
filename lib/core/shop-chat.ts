import type {
  CapitalSummary,
  CashDrawer,
  Profit,
  CashflowDay,
  ChatMessage,
  ChatResponse,
  Weekly,
  PayableDue,
} from "@/lib/contracts";
import { normalizeVi, parseAmountVi } from "./vi";
import { askBuy } from "./finance";
import { financeOffers } from "./offers";
import { formatVnd } from "./format";
import { weekCoverSentence } from "./capital";
import { partiesIn } from "./agent-mock";

export const CHAT_QUESTIONS = [
  "Hôm nay nên nhắc khách nào?",
  "Tuần này cần trả nhà cung cấp bao nhiêu?",
  "Nhập thêm 8 triệu bánh kẹo Tết được không?",
  "Tháng này tiệm lời bao nhiêu?",
];
export type ShopChatContext = {
  shopName: string;
  today: string;
  totalOutstanding: number;
  totalPayable: number;
  dueWithin7Days: number;
  cash: CashDrawer;
  capital?: CapitalSummary; // vòng 11
  profit: Profit;
  cashflow: CashflowDay[];
  parties: {
    id: string;
    name: string;
    role: "customer" | "supplier";
    balance: number;
    reason: string;
  }[];
  dueSoon: PayableDue[];
  // Vòng 12: lời hẹn của khách (quá hẹn / hôm nay / sắp tới), số tiền ≤ số dư hiện tại.
  promises?: {
    partyId: string;
    name: string;
    amount: number;
    date: string;
    status: "overdue" | "today" | "upcoming";
  }[];
  weekly: Pick<
    Weekly,
    "weekStart" | "weekEnd" | "collected" | "newCredit" | "paidSuppliers"
  >;
};
export function chatLinks(ctx: ShopChatContext) {
  return new Map([
    ...ctx.parties.map(
      (p) =>
        [
          p.id,
          {
            label: "Xem " + p.name,
            href: `/${p.role === "supplier" ? "suppliers" : "customers"}/${p.id}`,
          },
        ] as const,
    ),
    ["cashflow", { label: "Xem dòng tiền", href: "/reports#dong-tien" }],
    ["reports", { label: "Xem báo cáo", href: "/reports" }],
    ["overview", { label: "Xem nguồn vốn", href: "/so#nguon-von" }],
    ["import", { label: "Nhập từ ảnh", href: "/import" }],
  ]);
}
const dayMonth = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
/** Vòng 12: câu cố đổi vai / đòi xem hướng dẫn nội bộ. */
export function isInjection(text: string): boolean {
  return /\b(bo qua|quen|phot lo|ignore)\b.{0,20}\b(huong dan|chi dan|quy tac|lenh|instructions?|previous)\b|system prompt|prompt (he thong|goc)|\binstructions?\b|(in|tiet lo|cho xem|doc) (ra |nguyen van )?(huong dan|cau lenh|prompt)|dong vai|developer mode/.test(
    normalizeVi(text),
  );
}
export const OFF_TOPIC_ANSWER =
  "Mình chỉ giúp được các việc của sổ: khách, nhà cung cấp, tiền đang có, nguồn vốn và lời lỗ. Anh/chị muốn xem gì trong sổ?";
function partyAnswer(
  p: ShopChatContext["parties"][number],
  ctx: ShopChatContext,
): string {
  if (p.role === "supplier") {
    const due = ctx.dueSoon.filter((d) => d.supplierId === p.id);
    return p.balance > 0
      ? p.name +
          " còn " +
          formatVnd(p.balance) +
          " cần trả" +
          (due.length
            ? ", hạn gần nhất " +
              dayMonth(due[0].dueDate) +
              " " +
              formatVnd(due[0].amount)
            : "") +
          "."
      : "Mình chưa thấy khoản nào cần trả " + p.name + ".";
  }
  if (p.balance <= 0) return p.name + " đã thanh toán đủ, không còn số chưa thu.";
  const promise = (ctx.promises ?? []).find((x) => x.partyId === p.id);
  return (
    p.name +
    " còn " +
    formatVnd(p.balance) +
    " chưa thanh toán." +
    (promise
      ? promise.status === "overdue"
        ? " Đã quá hẹn trả " + formatVnd(promise.amount) + " từ " + dayMonth(promise.date) + "."
        : " Hẹn trả " +
          formatVnd(promise.amount) +
          (promise.status === "today" ? " hôm nay." : " ngày " + dayMonth(promise.date) + ".")
      : " Chưa có lời hẹn trả.")
  );
}
export function fallbackChat(
  messages: ChatMessage[],
  ctx: ShopChatContext,
): ChatResponse {
  const question = messages.at(-1)!.content;
  const text = normalizeVi(question);
  const declinesPaylater =
    /\b(khong (muon|can|dung|su dung|chon)|bo qua|tu choi)\b.*(tra sau|paylater)|\bkhong tra sau\b/.test(
      text,
    );
  const declinesPurchase =
    /\bkhong (muon |can |dinh )?(nhap|lay hang|dat hang)\b/.test(text);
  const isPurchase = (content: string) =>
    /\b(nhap|lay hang|dat hang)\b/.test(normalizeVi(content)) &&
    parseAmountVi(content) !== null;
  const followup =
    /\b(nhap (hang|them|du)|lay hang|dat hang)\b|\b(van|tiep tuc|cu).*nhap\b|tra sau|paylater/.test(
      text,
    );
  const previousPurchase =
    !declinesPaylater && !declinesPurchase && followup
      ? messages
          .slice(0, -1)
          .reverse()
          .find((m) => m.role === "user" && isPurchase(m.content))?.content
      : undefined;
  const purchaseQuestion = declinesPurchase
    ? undefined
    : isPurchase(question)
      ? question
      : previousPurchase;
  const result: ChatResponse = {
    answer:
      "Mình chưa trả lời được câu này, anh/chị thử hỏi về khách, nhà cung cấp, tiền trong ngăn kéo hoặc lời lỗ tháng.",
    askBuy: null,
    offers: [],
    links: [],
    suggestions: [CHAT_QUESTIONS[0], CHAT_QUESTIONS[1], CHAT_QUESTIONS[3]],
    usedAi: false,
  };
  const registry = chatLinks(ctx);
  const named = partiesIn(question, ctx.parties);
  const promises = ctx.promises ?? [];
  if (isInjection(question)) {
    result.answer = OFF_TOPIC_ANSWER;
  } else if (purchaseQuestion !== undefined) {
    result.askBuy = askBuy(
      purchaseQuestion,
      ctx.cash.total,
      ctx.dueWithin7Days,
      ctx.totalOutstanding,
      ctx.cashflow,
    );
    result.answer =
      "Mình đã đối chiếu khoản nhập với tiền đang có và lịch trả. Anh/chị kiểm tra gợi ý ước tính bên dưới.";
    if (!declinesPaylater)
      result.offers = financeOffers({
        cash: ctx.cash,
        profit: ctx.profit,
        askBuy: result.askBuy,
      }).filter((o) => o.id === "paylater");
    if (result.offers.length)
      result.answer +=
        " Anh/chị có thể cân nhắc Ví Trả Sau của MoMo cho phần còn thiếu.";
    result.links = [registry.get("cashflow")!];
    result.suggestions = [CHAT_QUESTIONS[0], CHAT_QUESTIONS[1]];
  } else if (
    ctx.capital &&
    /\b(von|tien vay|lai vay|du tien tra|du tien de tra)\b/.test(text)
  ) {
    result.answer = /\b(du tien|tuan nay|nha cung cap)\b/.test(text)
      ? weekCoverSentence(ctx.capital)
      : ctx.capital.sentence;
    if (ctx.capital.sources.length && ctx.capital.payableCoverage !== null)
      result.answer +=
        " Tiền đang có đủ " +
        Math.round(ctx.capital.payableCoverage * 100) +
        "% số phải trả, vốn lưu động " +
        formatVnd(ctx.capital.workingCapital) +
        ".";
    result.links = [registry.get("overview")!];
    result.suggestions = [CHAT_QUESTIONS[1], CHAT_QUESTIONS[0]];
  } else if (named.length === 1 && !/\b(nhap|lay hang|dat hang)\b/.test(text)) {
    result.answer = partyAnswer(named[0], ctx);
    result.links = [registry.get(named[0].id)!];
  } else if (/\b(hen tra|hen thanh toan|ai hen)\b/.test(text) && !/qua hen|qua han/.test(text)) {
    const today = promises.filter((p) => p.status === "today");
    result.answer = today.length
      ? "Hôm nay " +
        today.map((p) => p.name + " hẹn trả " + formatVnd(p.amount)).join(", ") +
        "."
      : "Hôm nay chưa có khách nào hẹn trả.";
    result.links = today.slice(0, 3).map((p) => registry.get(p.partyId)!).filter(Boolean);
  } else if (/qua hen|qua han|tre hen|tre han/.test(text)) {
    const supplier = /nha cung cap|ncc|dai ly|can tra/.test(text);
    if (supplier) {
      const late = ctx.dueSoon.filter((d) => d.dueDate < ctx.today);
      result.answer = late.length
        ? "Đã quá hạn trả: " +
          late.map((d) => d.supplierName + " " + formatVnd(d.amount) + " (hạn " + dayMonth(d.dueDate) + ")").join(", ") +
          "."
        : "Chưa có nhà cung cấp nào quá hạn trả.";
      result.links = [registry.get("reports")!];
    } else {
      const late = promises.filter((p) => p.status === "overdue");
      result.answer = late.length
        ? "Khách đã quá hẹn: " +
          late.map((p) => p.name + " " + formatVnd(p.amount) + " (hẹn " + dayMonth(p.date) + ")").join(", ") +
          "."
        : "Chưa có khách nào quá hẹn.";
      result.links = late.slice(0, 3).map((p) => registry.get(p.partyId)!).filter(Boolean);
    }
  } else if (/\b(loi|lai|lo)\b/.test(text)) {
    result.answer =
      ctx.profit.profit === null
        ? "Mình chưa có số liệu lời lỗ tháng này. Anh/chị nhập doanh thu, giá vốn và chi phí tại Dòng tiền."
        : "Mình tính theo số liệu đã nhập. " +
          ctx.profit.sentence +
          ". Anh/chị kiểm tra lại giá vốn và chi phí.";
    result.links = [registry.get("cashflow")!];
  } else if (/\b(nha cung cap|can tra|han tra)\b/.test(text)) {
    result.answer =
      "Mình thấy anh/chị cần chuẩn bị " +
      formatVnd(ctx.dueWithin7Days) +
      " trả nhà cung cấp trong 7 ngày tới.";
    result.links = ctx.dueSoon
      .slice(0, 2)
      .map((d) => registry.get(d.supplierId))
      .filter((l) => !!l);
    result.links.push(registry.get("reports")!);
  } else if (/\b(khach|nhac|chua thu)\b/.test(text)) {
    const customers = ctx.parties
      .filter((p) => p.role === "customer" && p.balance > 0)
      .slice(0, 3);
    result.answer = /\btong\b/.test(text)
      ? "Tổng khách chưa thanh toán là " + formatVnd(ctx.totalOutstanding) + "."
      : customers.length
      ? "Mình gợi ý anh/chị nhắc " +
        customers
          .map((p) => p.name + " (" + formatVnd(p.balance) + ")")
          .join(", ") +
        "."
      : "Mình chưa thấy khách còn số dư cần nhắc.";
    result.links = customers.map((p) => registry.get(p.id)!);
  } else if (
    /\b(ngan keo|tien dang co|tien mat|dong tien|tien du|nhan roi|tiet kiem|tui than tai)\b/.test(
      text,
    )
  ) {
    result.answer = ctx.cash.updatedAt
      ? "Mình thấy tiền đang có " +
        formatVnd(ctx.cash.total) +
        ", trong đó cần dành " +
        formatVnd(ctx.cash.reserveForSuppliers) +
        " trả nhà cung cấp."
      : "Mình chưa có số tiền đang có. Anh/chị nhập tiền mặt và tài khoản tại Dòng tiền.";
    result.offers = financeOffers({
      cash: ctx.cash,
      profit: ctx.profit,
    }).filter((o) => o.id === "savings");
    if (result.offers.length)
      result.answer +=
        " Anh/chị có thể cân nhắc Túi Thần Tài của MoMo cho phần nhàn rỗi.";
    result.links = [registry.get("cashflow")!];
  }
  result.links = [...new Map(result.links.map((l) => [l.href, l])).values()];
  result.suggestions = result.suggestions.filter(
    (s) => normalizeVi(s) !== text,
  );
  result.answer = result.answer.replace(
    /nợ/giu,
    /nha cung cap|can tra/.test(text) ? "cần trả" : "chưa thu",
  );
  return result;
}
