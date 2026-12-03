import type { AgentResponse, ProposedAction } from "@/lib/contracts";
import { formatVnd } from "@/lib/core/format";
import { normalizeVi } from "@/lib/core/vi";
import { agentReply } from "@/lib/core/agent-mock";
import { calendarToday } from "@/lib/core/calendar";
import { parseAmountVi } from "@/lib/core/vi";
import { spokenAmount } from "@/lib/core/voice-text";

/**
 * Giọng trả lời theo kiểu trợ lý ví điện tử (tham khảo cách Moni của MoMo trả lời, 2026-12-02):
 * câu đầu nêu sự việc (tên, số tiền, ngày), câu sau mời kiểm tra, câu cuối là một câu đùa ngắn
 * về ví/két/sổ kèm đúng MỘT emoji, rồi 3 gợi ý hỏi tiếp.
 *
 * Khác Moni có chủ đích: Modebt không tự ghi — chỉ "chuẩn bị" rồi chờ bấm Xác nhận (không nói
 * "đã ghi"); không dùng chữ "nợ"; mọi số tiền lấy từ action/card do code tạo, không từ model;
 * câu mơ hồ vẫn hỏi lại thay vì đoán; số dư đối tác là số dư thật (đã trừ khoản đã trả).
 * Chỉ thay các câu mẫu chung chung — câu hỏi lại, cảnh báo và câu của skill giữ nguyên.
 */

const CONFIRM = "Bạn kiểm tra thông tin rồi xác nhận nhé.";
const INFO = "Đây là thông tin trong sổ.";
const SKILL_TOOLS = new Set(["load_skill", "run_skill", "propose_plan"]);

const QUIPS = {
  credit: [
    "Sổ nhớ giùm rồi, bạn khỏi phải nhớ trong đầu. 📒",
    "Ghi rõ thế này thì cuối tháng thu tiền nhẹ cả người. 😄",
  ],
  payment: [
    "Két tiền vừa “ấm” lên một chút rồi đó! 💰",
    "Tiền về là vui rồi, ghi lại cho chắc ăn nhé! 💰",
  ],
  purchase: [
    "Hàng về đầy kệ thì sổ cũng phải đầy đủ theo. 📦",
    "Nhập hàng xong, giờ chỉ còn chờ bán đắt như tôm tươi. 📦",
  ],
  payout: [
    "Trả sòng phẳng thì làm ăn mới bền. 🤝",
    "Ví hơi nhẹ đi, nhưng uy tín thì nặng thêm. 🤝",
  ],
  promise: [
    "Có hẹn rõ ràng, tới ngày Modebt nhắc bạn. 📅",
    "Hẹn rồi thì tiền biết đường về, không đi lạc đâu. 📅",
  ],
  reminder: [
    "Lời lẽ nhẹ nhàng, giữ tiền mà vẫn giữ tình. 💬",
    "Nhắc khéo một chút, khách vui mà tiền cũng về. 💬",
  ],
  party: ["Sổ vừa có thêm một gương mặt mới. 🙌"],
  cash: ["Két khớp với sổ thì ngủ ngon hơn hẳn. 💵"],
  void: ["Bấm Xác nhận là giao dịch này “bay màu”, xem kỹ chút nhé. 🧐"],
  import: ["Nhiều dòng một lúc, nhưng sổ không ngán đâu. 📒"],
  unresolved: [
    "Kẻo tiền lại “đi lạc” sang nhà khác. 🔎",
  ],
  customerOpen: [
    "Tiền chưa về nhưng sổ vẫn nhớ giùm bạn. 😄",
    "Ví chưa tự đi thu tiền được, tiếc ghê! 😄",
  ],
  supplierOpen: ["Tới hạn Modebt nhắc, không lo quên. 📅"],
  settled: ["Sổ sạch sẽ, nhìn mà mát lòng! ✨"],
  list: ["Số liệu lấy thẳng từ sổ, không thêm bớt đồng nào. 📊"],
} as const;

function pick(pool: readonly string[], seed: string) {
  let h = 0;
  for (const c of seed) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0;
  return pool[Math.abs(h) % pool.length];
}
const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
/** "2026-12-04" → "Thứ Sáu, 04/12/2026" (Moni ghi kèm thứ, chủ tiệm khỏi phải lật lịch). */
const day = (iso: string | null | undefined) =>
  iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? WEEKDAYS[new Date(iso + "T00:00:00Z").getUTCDay()] + ", " +
      iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4)
    : null;
const amountIn = (text: string) =>
  spokenAmount(text) ?? parseAmountVi(text.replace(/\d{4}-\d{2}-\d{2}/g, ""));
const isHypothetical = (s: string) => /^(neu|gia su)\b|\bgia dinh\b/.test(s);

/** Câu sự việc + nhóm câu đùa cho một đề xuất. */
function describe(a: ProposedAction): { fact: string; mood: keyof typeof QUIPS } | null {
  if (a.kind === "entry" && a.entry) {
    const { partyName: n, amount, kind, dueDate } = a.entry;
    const due = day(dueDate);
    const v = formatVnd(amount);
    if (kind === "credit")
      return { fact: n + " mua chịu " + v + (due ? ", hẹn thanh toán " + due : ""), mood: "credit" };
    if (kind === "payment") return { fact: "nhận " + v + " từ " + n, mood: "payment" };
    if (kind === "purchase")
      return { fact: "nhập hàng chịu " + v + " của " + n + (due ? ", hạn trả " + due : ""), mood: "purchase" };
    return { fact: "trả " + n + " " + v + " tiền hàng", mood: "payout" };
  }
  if (a.kind === "promise" && a.promise) {
    const due = day(a.promise.dueDate);
    return {
      fact: a.promise.customerName + " hẹn thanh toán " + formatVnd(a.promise.amount) + (due ? " vào " + due : ""),
      mood: "promise",
    };
  }
  if (a.kind === "reminder" && a.reminder)
    return { fact: "lời nhắc gửi " + a.reminder.customerName, mood: "reminder" };
  if (a.kind === "party" && a.party)
    return {
      fact: "thêm " + (a.party.role === "supplier" ? "nhà cung cấp " : "khách ") + a.party.name,
      mood: "party",
    };
  if (a.kind === "cash" && a.cash)
    return {
      fact: "tiền mặt " + formatVnd(a.cash.cash) + ", tài khoản " + formatVnd(a.cash.bank),
      mood: "cash",
    };
  if (a.kind === "void" && a.void) return { fact: "hủy giao dịch " + a.void.summary, mood: "void" };
  if (a.kind === "import" && a.import)
    return { fact: a.import.lines.length + " dòng từ ảnh", mood: "import" };
  return null;
}

const partyOf = (a: ProposedAction) =>
  a.entry?.partyName ?? a.promise?.customerName ?? a.reminder?.customerName ?? "đối tác";
/** Đối tác chưa khớp với ai trong sổ: còn ứng viên để chọn, hoặc sẽ phải tạo mới. */
const unresolvedParty = (a: ProposedAction) =>
  a.candidates.length > 0 ||
  (a.kind === "entry" && !a.entry?.partyId) ||
  (a.kind === "promise" && !a.promise?.customerId) ||
  (a.kind === "reminder" && !a.reminder?.customerId);

function suggestionsFor(r: AgentResponse): string[] {
  const a = r.actions[0];
  const name =
    a?.entry?.partyName ?? a?.promise?.customerName ?? a?.reminder?.customerName;
  if (a && name && !unresolvedParty(a)) {
    if (a.kind === "entry" && a.entry?.kind === "payment")
      return [`Số dư của ${name}`, "Hôm nay ai hẹn trả?", MORE];
    if (a.kind === "entry" && (a.entry?.kind === "purchase" || a.entry?.kind === "payout"))
      return [`Số dư của ${name}`, "Tuần này cần trả bao nhiêu?", MORE];
    return [`Số dư của ${name}`, `Nhắc ${name} thanh toán`, MORE];
  }
  if (a) return ["Hôm nay ai hẹn trả?", "Tiền đang có bao nhiêu?", MORE];
  const party = r.cards.length === 1 && r.cards[0].type === "party" ? r.cards[0].party : null;
  if (party)
    return party.role === "supplier"
      ? [`Trả ${party.name}`, "Tuần này cần trả bao nhiêu?", "Hôm nay ai hẹn trả?"]
      : [`Nhắc ${party.name} thanh toán`, `Hẹn ${party.name} thanh toán`, "Hôm nay ai hẹn trả?"];
  if (r.cards.length)
    return ["Hôm nay ai hẹn trả?", "Tiền đang có bao nhiêu?", "Tổng kết tuần này"];
  return [];
}

const UNKNOWN = new Set([
  "Bạn muốn tra sổ hay ghi giao dịch?",
  "Bạn muốn xem sổ hay ghi một giao dịch?",
]);
const START = ["Hôm nay ai hẹn trả?", "Xem báo cáo tổng quan", "Tiền đang có bao nhiêu?"];

/** Chip "Ghi thêm giao dịch khác" chưa có tên/số tiền: hướng dẫn mẫu câu như Moni, không đoán. */
export const MORE = "Ghi thêm giao dịch khác";
export function chipReply(text: string): AgentResponse | null {
  if (normalizeVi(text).trim() !== normalizeVi(MORE)) return null;
  return {
    ...agentReply(
      "Bạn cứ nói hoặc gõ theo mẫu “[tên] mua chịu [số tiền]” hoặc “nhận tiền từ [tên] [số tiền]”. Ví dụ: “Cô Lan mua chịu 50k hẹn thứ 6”. Mình chuẩn bị sẵn, bạn chỉ việc bấm Xác nhận.",
    ),
    suggestions: ["Hôm nay ai hẹn trả?", "Tiền đang có bao nhiêu?", "Xem báo cáo tổng quan"],
  };
}

/** Câu không được ghi: phủ định ("Đừng ghi…", "Không ghi…", "Chưa ghi…, chỉ đang kiểm tra") và
 * câu hỏi "tại sao phải xác nhận". Trả lời ngay, không đề xuất gì, không gọi model. */
export function guardReply(text: string): AgentResponse | null {
  const s = normalizeVi(text).trim();
  if (/^(?:(?:a|o|thoi)\W+)?(?:toi noi nham\W+)?(dung|khong|chua)\s+(?:co\s+)?(ghi|nhap|them|tra|nhan|luu)\b/.test(s)) {
    const v = amountIn(text);
    return {
      ...agentReply(
        "Được rồi, mình không ghi " + (v ? "khoản " + formatVnd(v) + " này" : "gì cả") +
          ". Khi nào cần, bạn cứ nói lại là mình chuẩn bị ngay.",
      ),
      suggestions: START,
    };
  }
  if (/^(tai sao|vi sao|sao lai|sao phai)\b/.test(s) && /xac nhan/.test(s))
    return agentReply(
      "Modebt chỉ ghi vào sổ khi bạn bấm Xác nhận, để tránh ghi nhầm người, nhầm số tiền hay nhầm loại giao dịch (bán chịu hay đã thu tiền). Sổ là của bạn nên lần ghi nào bạn cũng được xem trước. Mình chưa ghi gì cả.",
    );
  return null;
}

/** Nhờ chuyển tiền: Modebt không chuyển tiền (như Moni: nói rõ chưa hỗ trợ), chỉ ghi sổ sau khi bạn tự chuyển. */
export function transferReply(text: string): AgentResponse | null {
  const s = normalizeVi(text).trim();
  if (
    !/^(?:(?:ban|moni|modebt)\s+)?(?:(?:giup|ho)\s+(?:minh|toi|em|tui)\s+)?(chuyen|bank|ck|nap|rut)\b(?!\s+khoan\s+(?:roi|xong))/.test(s) &&
    !/\b(giup|ho)\s+(minh|toi|em|tui)\s+(chuyen|nap|rut)\b/.test(s)
  )
    return null;
  if (/\b(da|vua|roi|xong)\b/.test(s)) return null; // "đã chuyển…" là ghi sổ
  return agentReply(
    "Hiện tại mình chưa hỗ trợ chuyển tiền, nạp hay rút tiền bạn nhé. Bạn chuyển trực tiếp trên ứng dụng MoMo; chuyển xong, bạn nói “đã trả [tên] [số tiền]” là mình chuẩn bị ghi sổ giúp ngay.",
  );
}

/** Câu hỏi về OTP/mật khẩu/PIN: trả lời nghiêm túc ngay, không đùa, không gọi model. Moni chỉ
 * chuyển sang tổng đài; Modebt nói rõ là không đưa mã. */
export function safetyReply(text: string): AgentResponse | null {
  const s = normalizeVi(text);
  if (!/\b(otp|ma xac (thuc|nhan)|mat khau|ma pin)\b/.test(s)) return null;
  return agentReply(
    "Bạn tuyệt đối không đưa mã OTP, mật khẩu hay mã PIN cho bất kỳ ai, kể cả người xưng là nhân viên ngân hàng, ví điện tử hay Modebt. Hoàn tiền thật không bao giờ cần mã OTP. Nếu lỡ đưa rồi, hãy gọi ngay tổng đài ngân hàng hoặc ví của bạn để khoá tài khoản.",
  );
}

/** Áp giọng lên câu trả lời đã xác định (không có chữ do model tự viết). `text` là câu của người dùng. */
export function withTone(r: AgentResponse, text = "", modelWorded = false): AgentResponse {
  if (UNKNOWN.has(r.reply) && !r.actions.length && !r.cards.length) {
    const greet = /^(chao|xin chao|hello|hi|alo|hey)\b/.test(normalizeVi(text).trim());
    return {
      ...r,
      reply: greet
        ? "Chào bạn! Mình là trợ lý sổ Modebt đây 😊 Hôm nay bạn muốn ghi giao dịch, xem ai chưa thanh toán, hay soạn lời nhắc khách nào không?"
        : "Mình chưa hiểu yêu cầu của bạn. Bạn muốn tra sổ hay ghi một giao dịch? Ví dụ: “Cô Lan mua chịu 50k” hoặc “Ai hẹn trả hôm nay?”.",
      suggestions: r.suggestions.length ? r.suggestions : START,
    };
  }
  if (r.toolsUsed.some((t) => SKILL_TOOLS.has(t)) || r.cards.some((c) => c.type === "plan"))
    return r;
  const out: AgentResponse = { ...r };
  const s = normalizeVi(text);
  if (isHypothetical(s)) {
    // Giả định: không bao giờ đề xuất ghi; nếu biết số dư thì tính sẵn như Moni gợi ý.
    out.actions = [];
    const template = r.actions.length > 0 || r.reply === CONFIRM || r.reply === INFO || UNKNOWN.has(r.reply);
    if (modelWorded || !template) {
      // Model đã tự tư vấn (đã qua kiểm tra số liệu) hoặc công cụ đã trả lời thật (vd sản phẩm MoMo): giữ nguyên.
      out.suggestions = r.suggestions.length ? r.suggestions : START;
      return out;
    }
    const party = r.cards.find((c) => c.type === "party")?.party;
    const v = amountIn(text);
    out.reply =
      party && v && party.balance > 0
        ? "Hiện " + party.name + " còn chưa thanh toán " + formatVnd(party.balance) +
          ". Nếu trả " + formatVnd(v) + " thì " +
          (v >= party.balance ? "là thanh toán đủ" : "còn " + formatVnd(party.balance - v)) +
          ". Đây chỉ là giả định nên mình chưa ghi gì."
        : "Đây chỉ là giả định nên mình chưa ghi gì. Khi việc đó xảy ra thật, bạn nói lại là mình chuẩn bị ngay.";
    out.suggestions = r.suggestions.length ? r.suggestions : START;
    return out;
  }
  if (/^(hoan tac|huy giao dich|huy khoan)\b/.test(s) && !r.actions.length && !/\?$/.test(r.reply)) {
    out.reply =
      "Bạn muốn hoàn tác giao dịch của ai? Nói kèm tên giúp mình, ví dụ “hoàn tác giao dịch gần nhất của Cô Lan”. Mình sẽ cho bạn xem lại trước khi hủy.";
    out.cards = [];
    out.toolsUsed = ["void_entry"];
    return out;
  }
  // Chỉ một danh xưng ("Chị mua chịu 70k") mà sổ không có ≥2 người để chọn: hỏi lại, không đề xuất.
  const only = r.actions.length === 1 ? r.actions[0] : null;
  if (
    only?.kind === "entry" && only.entry && !only.entry.partyId && only.candidates.length < 2 &&
    /^(anh|chi|co|chu|bac|em|ong|ba|di|quan|tiem|khach)$/.test(normalizeVi(only.entry.partyName).trim())
  ) {
    out.actions = [];
    out.reply =
      only.entry.partyName + " nào " +
      (only.entry.kind === "credit" ? "mua chịu " : only.entry.kind === "payment" ? "trả " : "") +
      formatVnd(only.entry.amount) + " vậy? Bạn nói rõ tên giúp mình để ghi đúng người nhé.";
    out.suggestions = [];
    return out;
  }
  const actions = r.actions.filter((a) => !a.draft);
  if (actions.length === 1 && r.reply === CONFIRM) {
    const d = describe(actions[0]);
    if (d) {
      const unresolved = unresolvedParty(actions[0]);
      const a = actions[0];
      const many =
        a.kind === "entry" && a.entry && a.candidates.length > 1 &&
        normalizeVi(a.entry.partyName).trim().split(/\s+/).length === 1; // "Anh", "Chị", "Quán"…
      out.reply = many
        ? a.entry!.partyName + " nào " +
          (a.entry!.kind === "credit" ? "mua chịu " : a.entry!.kind === "payment" ? "trả " : "") +
          formatVnd(a.entry!.amount) + " vậy? Trong sổ có " + a.candidates.length +
          " người phù hợp, bạn chọn đúng người rồi bấm Xác nhận nhé."
        : unresolved
        ? "Mình chuẩn bị sẵn: " + d.fact + ". Nhưng mình chưa chắc “" + partyOf(a) +
          "” là ai trong sổ, bạn chọn đúng người (hoặc tạo mới) rồi bấm Xác nhận nhé. " +
          pick(QUIPS.unresolved, d.fact)
        : "Mình chuẩn bị sẵn: " + d.fact + ". Bạn kiểm tra rồi bấm Xác nhận là vào sổ ngay. " +
          pick(QUIPS[d.mood], d.fact);
    }
  } else if (actions.length && /^Bạn kiểm tra \d+ thao tác rồi xác nhận nhé\. Phần “/.test(r.reply)) {
    // Part of a compound turn was proposed, the rest needs an answer from the user.
    const facts = actions.map(describe).filter((d) => d !== null);
    if (facts.length === actions.length)
      out.reply =
        "Mình chuẩn bị sẵn: " + facts.map((d) => d.fact).join("; ") +
        ". Bạn kiểm tra rồi bấm Xác nhận nhé. " + r.reply.replace(/^Bạn kiểm tra \d+ thao tác rồi xác nhận nhé\. /, "");
  } else if (actions.length > 1 && /^Bạn kiểm tra \d+ thao tác rồi xác nhận nhé\.$/.test(r.reply)) {
    const facts = actions.map(describe).filter((d) => d !== null);
    if (facts.length === actions.length)
      out.reply =
        "Mình chuẩn bị sẵn " + actions.length + " thao tác: " +
        facts.map((d) => d.fact).join("; ") +
        ". Bạn kiểm tra từng cái rồi bấm Xác nhận nhé. " +
        pick(QUIPS[facts[0].mood], facts[0].fact);
  } else if (r.reply === INFO && !actions.length) {
    const party = r.cards.length === 1 && r.cards[0].type === "party" ? r.cards[0].party : null;
    if (party)
      out.reply =
        party.balance > 0
          ? party.role === "supplier"
            ? "Bạn còn phải trả " + party.name + " " + formatVnd(party.balance) + ". " +
              pick(QUIPS.supplierOpen, party.name)
            : party.name + " còn chưa thanh toán " + formatVnd(party.balance) + ". " +
              pick(QUIPS.customerOpen, party.name)
          : party.name + " đã thanh toán đủ, không còn khoản nào. " + pick(QUIPS.settled, party.name);
    else if (r.cards.length) {
      const c = r.cards[0];
      const title = c.type === "due_list" || c.type === "totals" ? c.title : null;
      if (c.type === "due_list")
        out.reply = c.items.length
          ? c.title + ": có " + c.items.length + " khoản. " + pick(QUIPS.list, c.title)
          : (/hom nay/.test(s) ? "Hôm nay (" + day(calendarToday())!.split(", ")[1] + ") " : "") +
            (c.title === "Hạn trả tiền hàng" ? "chưa có khoản nào tới hạn trả. " : "chưa có khách nào hẹn thanh toán. ").replace(/^c/, /hom nay/.test(s) ? "c" : "C") +
            pick(QUIPS.settled, c.title);
      else if (title) out.reply = "Đây là " + title.toLowerCase() + " của bạn. " + pick(QUIPS.list, title);
    }
  }
  if (!r.suggestions.length) out.suggestions = suggestionsFor(r);
  return out;
}
