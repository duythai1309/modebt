import { z } from "zod";
import type { AgentResponse } from "@/lib/contracts";
import type { AgentContext } from "@/lib/core/agent-mock";
import { agentReply } from "@/lib/core/agent-mock";
import { calendarToday, shiftDay } from "@/lib/core/calendar";
import { formatVnd } from "@/lib/core/format";
import { normalizeVi, parseAmountVi } from "@/lib/core/vi";

/**
 * Gợi ý sản phẩm tài chính MoMo theo cách Moni làm (docs/briefs/moni-ref, 2026-12-03):
 * nêu tên sản phẩm, "phù hợp khi nào", rồi lưu ý rủi ro; không nêu lãi suất/hạn mức,
 * không hứa lợi nhuận, luôn nhắc kiểm tra trực tiếp trên ứng dụng MoMo.
 * Khác Moni: số tiền lấy từ sổ của tiệm, và việc trong sổ (thu khách, hẹn NCC) được ưu tiên trước khi vay.
 */
export const MomoNeed = z.enum(["idle", "short", "receive", "auto"]);
export const momoSchema = z.strictObject({ need: MomoNeed.default("auto") });
export const MOMO_DESCRIPTION =
  "Gợi ý sản phẩm tài chính của MoMo hợp với tình hình tiền của tiệm: idle = tiền nhàn rỗi, muốn sinh lời/tiết kiệm (Túi Thần Tài, Tiết kiệm online, Chứng chỉ quỹ); short = thiếu/kẹt tiền, cần vốn nhập hàng, hỏi vay/trả sau (Ví Trả Sau, Vay nhanh); receive = muốn khách trả nhanh, nhận chuyển khoản (QR thanh toán, Loa báo chuyển khoản); auto = tự chọn theo sổ. Số tiền do code tính từ sổ.";

export function needFromText(text: string): z.infer<typeof MomoNeed> | null {
  const s = normalizeVi(text);
  if (/(nhan roi|sinh loi|tiet kiem|tui than tai|chung chi quy|dau tu|gui tiet kiem|tien du|de danh)/.test(s))
    return "idle";
  if (/(ket tien|thieu tien|can von|vay|tra sau|thieu von|xoay tien|het tien)/.test(s)) return "short";
  if (/(\bqr\b|ma qr|quet ma|loa bao|soundbox|chuyen khoan|tien le|thoi tien|khach tra nhanh)/.test(s))
    return "receive";
  if (/\bmomo\b/.test(s) && /(san pham|goi y|co gi|nen dung)/.test(s)) return "auto";
  return null;
}

export function momoFigures(ledger: AgentContext) {
  const today = calendarToday(new Date(ledger.now));
  const week = shiftDay(today, 7);
  const cash = (ledger.cash?.cash ?? 0) + (ledger.cash?.bank ?? 0);
  const events = ledger.events ?? [];
  const due = (kind: "collect" | "pay") =>
    events.filter((e) => e.kind === kind && e.date <= week).reduce((s, e) => s + e.amount, 0);
  // Without calendar events (older contexts), fall back to supplier next-due items.
  const payableSoon = events.length
    ? due("pay")
    : ledger.parties
        .filter((p) => p.role === "supplier" && p.nextDue && p.nextDue.dueDate <= week)
        .reduce((s, p) => s + (p.nextDue?.amount ?? 0), 0);
  const receivableSoon = due("collect");
  const reserve = Math.ceil(cash / 5);
  const idle = Math.floor(Math.max(0, cash - payableSoon - reserve) / 100000) * 100000;
  const short = Math.max(0, payableSoon - cash);
  return { cash, payableSoon, receivableSoon, reserve, idle, short };
}

export function momoProducts(raw: unknown, ledger: AgentContext, text = ""): AgentResponse {
  let { need } = momoSchema.parse(raw ?? {});
  if (need === "auto") need = needFromText(text) ?? "auto";
  const f = momoFigures(ledger);
  if (need === "auto") need = f.short > 0 ? "short" : f.idle >= 1000000 ? "idle" : "receive";
  const lines: string[] = [];
  const s = normalizeVi(text);
  // An amount the person names ("5 triệu", "10 triệu") is the base, like Moni does.
  const said = parseAmountVi(text);
  const asked = said && said >= 100000 ? said : null;
  if (need === "idle") {
    const base = asked ?? f.idle;
    if (asked)
      lines.push(`Với ${formatVnd(asked)} tiền nhàn rỗi, bạn có thể cân nhắc trên MoMo theo thời gian cần dùng tiền và mức chịu rủi ro:`);
    else if (f.idle >= 1000000)
      lines.push(`Tiệm đang có ${formatVnd(f.cash)}; sau khi giữ ${formatVnd(f.payableSoon)} trả nhà cung cấp 7 ngày tới và ${formatVnd(f.reserve)} vốn quay vòng, còn khoảng ${formatVnd(f.idle)} nhàn rỗi. Bạn có thể cân nhắc trên MoMo theo thời gian cần dùng tiền:`);
    else
      lines.push(`Tiền nhàn rỗi của tiệm hiện chưa nhiều (đang có ${formatVnd(f.cash)}, cần giữ ${formatVnd(f.payableSoon)} trả nhà cung cấp 7 ngày tới). Khi có dư, bạn có thể cân nhắc trên MoMo:`);
    lines.push(
      "",
      "1. Cần linh hoạt, rút lúc nào cũng được: Túi Thần Tài",
      "• Hợp giữ tiền dự phòng ngắn hạn của tiệm.",
      "• Mức sinh lời không cố định; xem lợi suất hiện tại và điều kiện rút trước khi xác nhận.",
      "",
      "2. Chắc chắn hơn, chưa cần dùng một thời gian: Tiết kiệm online",
      "• Hợp với khoản chắc chắn chưa dùng trong 3–12 tháng.",
      "• Xem kỹ lãi suất, kỳ hạn và quy định rút trước hạn.",
      "",
      "3. Chấp nhận lên xuống để tìm sinh lời cao hơn: Chứng chỉ quỹ",
      "• Hợp mục tiêu từ 1–3 năm trở lên.",
      "• Giá trị có thể tăng hoặc giảm, không được đảm bảo sinh lời.",
    );
    if (base >= 1000000) {
      const flex = Math.round((base * 0.6) / 100000) * 100000;
      lines.push(
        "",
        "Gợi ý phân bổ thận trọng:",
        `• ${formatVnd(flex)} vào Túi Thần Tài để rút khi cần nhập hàng.`,
        `• ${formatVnd(base - flex)} vào tiết kiệm online hoặc chứng chỉ quỹ, tùy thời gian và mức chịu rủi ro.`,
      );
    }
    lines.push("", "Đừng bỏ hết vốn quay vòng của tiệm vào đây nhé. Lợi suất, phí và rủi ro bạn xem trực tiếp trên ứng dụng MoMo trước khi quyết định.");
  } else if (need === "short") {
    const collect =
      f.receivableSoon > 0
        ? `• Thu trước ${formatVnd(f.receivableSoon)} khách đã tới hạn hoặc hẹn trả trong 7 ngày tới.`
        : "• Nhắc khách đang mua chịu thanh toán sớm.";
    const caveats = [
      "Lưu ý trước khi vay:",
      "• Chỉ vay số tiền chắc trả đúng hạn sau khi bán hàng.",
      "• Tính cả giá nhập hàng, thời gian xoay vòng vốn và tổng số tiền phải trả.",
      "• Không vay khoản mới để trả khoản cũ.",
    ];
    const close = "Bạn mở MoMo, vào mục Ví Trả Sau hoặc Vay nhanh để xem mình có được hỗ trợ không nhé; hạn mức và điều kiện tùy từng tài khoản.";
    const gap = f.short > 0 ? ` 7 ngày tới tiệm cần trả nhà cung cấp ${formatVnd(f.payableSoon)}, đang có ${formatVnd(f.cash)}, còn thiếu ${formatVnd(f.short)}.` : "";
    if (/\bmomo\b/.test(s) && !asked) {
      // "MoMo có gì giúp…": products first, like Moni; ledger steps go into the caveats.
      lines.push(
        "Nếu cần vốn nhập hàng trước, bạn có thể kiểm tra trong MoMo các lựa chọn sau:" + gap,
        "",
        "• Ví Trả Sau: hợp khoản thanh toán ngắn hạn nếu tài khoản được cấp hạn mức.",
        "• Vay nhanh: xem điều kiện, hạn mức, lãi, phí và lịch trả ngay trên ứng dụng.",
        "",
        ...caveats,
        "• Vay ít đi bằng cách " + collect.charAt(2).toLowerCase() + collect.slice(3),
        "",
        close,
      );
    } else {
      lines.push(
        (asked ? `Có một số hướng để bạn xoay ${formatVnd(asked)} nhập hàng:` : "Có một số hướng để tiệm xoay vốn nhập hàng:") + gap,
        "",
        "1. Thu tiền khách trước",
        collect,
        "",
        "2. Thương lượng với nhà cung cấp",
        "• Nhập hàng trước, trả sau 7–30 ngày.",
        "",
        "3. Nhập hàng theo vòng quay",
        "• Chia thành 2–3 đợt, ưu tiên hàng bán nhanh, thiết yếu.",
        "",
        "4. Ví Trả Sau hoặc Vay nhanh trên MoMo",
        "• Ví Trả Sau hợp khoản ngắn hạn nếu được cấp hạn mức; Vay nhanh có điều kiện, lãi, phí hiện ngay trên ứng dụng.",
        "",
        ...caveats,
        "",
        "Nếu muốn, mình xem sổ giúp bạn tính tiệm trả được bao nhiêu mỗi tháng trước khi vay nhé.",
      );
    }
  } else {
    lines.push(
      "Để khách trả tiền nhanh, không cần thối tiền lẻ, bạn có thể dùng mã QR thanh toán MoMo tại quầy. Khách chỉ cần quét QR là tiền vào ngay, tiệm nhận được thông báo giao dịch rõ ràng.",
      "",
      "• Loa báo chuyển khoản MoMo: báo tiền vào bằng âm thanh, hạn chế nhầm giao dịch lúc đông khách.",
      "• Mã QR nhận tiền của tiệm có sẵn trong Cài đặt của Modebt, in ra dán ở quầy là dùng được.",
      "",
      "Tiền khách trả qua QR bạn nhớ ghi vào sổ để số dư luôn khớp nhé.",
    );
  }
  return { ...agentReply(lines.join("\n"), "momo_products"), usedAi: false };
}
