import { ChatRequest, type ChatResponse } from "../shared/contracts";
import type { createMock } from "../shared/mock";
import type { round3Mock } from "./r3-mock";
import { normalizeVi, amount, formatVnd, reason } from "./format";
import { CHAT_PROMPTS } from "./chat";
export function chatMock(
  store: ReturnType<typeof createMock>,
  finance: ReturnType<typeof round3Mock>,
) {
  return {
    async chat(
      body: ChatRequest,
      _signal?: AbortSignal,
    ): Promise<ChatResponse> {
      const p = ChatRequest.parse(body);
      const question = p.messages.at(-1)!;
      if (question.role !== "user")
        throw new Error("Tin cuối phải là câu hỏi của bạn.");
      const text = normalizeVi(question.content);
      const reports = await store.getReports();
      const base = {
        usedAi: false,
        suggestions: CHAT_PROMPTS.filter((s) => s !== question.content).slice(
          0,
          3,
        ),
        askBuy: null,
      };
      if (/nhap|lay hang|dat hang/.test(text) && amount(question.content) > 0) {
        const buy = await finance.askBuy({ question: question.content });
        return {
          ...base,
          answer: `Mình gợi ý anh/chị cân nhắc nhập từng đợt, sau khi kiểm tra tiền thực có và lịch trả. ${buy.headline}.`,
          askBuy: buy,
          links: [
            { label: "Xem ngăn kéo", href: "/cashflow" },
            { label: "Nhập từ ảnh", href: "/import" },
          ],
        };
      }
      if (/loi|lo thang|doanh thu|chi phi/.test(text)) {
        const profit = await finance.getProfit();
        return {
          ...base,
          answer:
            profit.profit === null
              ? "Mình chưa có số liệu tháng này. Anh/chị nhập doanh thu, giá vốn và chi phí ở mục Lời lỗ tháng trong ngăn kéo nhé."
              : `Mình ước tính từ sổ: ${profit.sentence}. Doanh thu ${formatVnd(profit.revenue!)}; giá vốn ${formatVnd(profit.cogs!)}; chi phí ${formatVnd(profit.expenses!)}. Anh/chị kiểm tra các khoản đã nhập nhé.`,
          links: [
            {
              label:
                profit.profit === null
                  ? "Nhập số liệu tháng"
                  : "Xem số liệu lời lỗ",
              href: "/cashflow",
            },
          ],
        };
      }
      if (/nha cung cap|can tra|tien hang/.test(text))
        return {
          ...base,
          answer: `Trong 7 ngày tới, anh/chị cần chuẩn bị ${formatVnd(reports.dueWithin7Days)} trả nhà cung cấp. ${reports.payableSchedule
            .filter((d) => d.dueDate)
            .slice(0, 2)
            .map((d) => `${d.supplierName}: ${formatVnd(d.amount)}`)
            .join("; ")}. Mình chưa cộng khoản khách hẹn vào tiền đang có.`,
          links: reports.payableSchedule.slice(0, 2).map((d) => ({
            label: `Xem ${d.supplierName}`,
            href: `/suppliers/${d.supplierId}`,
          })),
        };
      if (/nhac|khach|thu truoc/.test(text)) {
        const cs = reports.collectFirst
          .filter((c) => c.balance > 0)
          .slice(0, 2);
        return {
          ...base,
          answer: cs.length
            ? `Anh/chị nên liên hệ ${cs.map((c) => `${c.name}: ${formatVnd(c.balance)} (${reason(c).toLowerCase()})`).join("; ")} trước. Mình gợi ý anh/chị mở sổ khách để đối chiếu và soạn lời nhắc.`
            : "Mình chưa thấy khách cần nhắc. Anh/chị có thể xem lại danh sách khách hoặc bổ sung khoản ghi.",
          links: cs.length
            ? cs.map((c) => ({
                label: `Xem ${c.name}`,
                href: `/customers/${c.id}`,
              }))
            : [{ label: "Xem báo cáo", href: "/reports" }],
        };
      }
      if (/ngan keo|tien dang co|tien mat|tai khoan/.test(text)) {
        const cash = await finance.getCash();
        return {
          ...base,
          answer: cash.updatedAt
            ? `Tiền đang có ${formatVnd(cash.total)}, gồm tiền mặt ${formatVnd(cash.cash)} và tài khoản ${formatVnd(cash.bank)}. Mình thấy ${formatVnd(cash.reserveForSuppliers)} cần dành trả hàng; anh/chị kiểm tra tiền thực tế trước khi chi nhé.`
            : "Mình chưa có số tiền đang có. Anh/chị nhập tiền mặt và tài khoản trong Ngăn kéo ảo nhé.",
          links: [{ label: "Mở ngăn kéo", href: "/cashflow" }],
        };
      }
      return {
        ...base,
        answer:
          "Mình chưa trả lời được câu này, anh/chị thử hỏi về khách, nhà cung cấp, tiền trong ngăn kéo hoặc lời lỗ tháng.",
        links: [],
      };
    },
  };
}
