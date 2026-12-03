import { mockSkill, type SkillContext } from "./skills";
import { digitizeVi, spokenAmount } from "./voice-text";
import type {
  AgentRequest,
  AgentResponse,
  AgentToolName,
  CalendarEvent,
  CapitalSummary,
  CustomerSummary,
  EntryKind,
  ProposedAction,
} from "../contracts";
import { calendarToday, shiftDay } from "./calendar";
import { weekCoverSentence } from "./capital";
import { fallbackParse } from "./fallback-entry";
import { formatVnd } from "./format";
import {
  normalizeVi,
  stripHonorific,
  matchCustomer,
  parseAmountVi,
} from "./vi";

export type AgentContext = SkillContext & {
  now: string;
  parties: CustomerSummary[];
  events?: CalendarEvent[];
  viewer?: boolean;
  cash?: { cash: number; bank: number };
  weekly?: { newCredit: number; collected: number };
  capital?: CapitalSummary;
};
export function agentDate(text: string, today: string): string | null {
  const s = normalizeVi(text);
  const explicit = s.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (explicit)
    return Number.isFinite(Date.parse(explicit[1])) &&
      new Date(explicit[1]).toISOString().startsWith(explicit[1] + "T")
      ? explicit[1]
      : null;
  const local = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if (local) {
    const iso =
      (local[3] ?? today.slice(0, 4)) +
      "-" +
      local[2].padStart(2, "0") +
      "-" +
      local[1].padStart(2, "0");
    return agentDate(iso, today);
  }
  const nextMonthDay = s.match(/\bmung (\d{1,2}) thang sau\b/);
  if (nextMonthDay) {
    const day = Number(nextMonthDay[1]);
    const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), day));
    return d.getUTCDate() === day ? d.toISOString().slice(0, 10) : null;
  }
  if (s.includes("cuoi thang sau"))
    return new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) + 1, 0))
      .toISOString()
      .slice(0, 10);
  // "cuối tuần (này)" = Chủ nhật của tuần hiện tại.
  if (/\bcuoi tuan\b/.test(s) && !/tuan sau/.test(s))
    return shiftDay(today, (7 - new Date(today + "T00:00:00Z").getUTCDay()) % 7);
  const dayOfMonth = s.match(/\bmung (\d{1,2})\b/);
  if (dayOfMonth) {
    const day = Number(dayOfMonth[1]);
    let d = new Date(today + "T00:00:00Z");
    d.setUTCDate(day);
    if (d.toISOString().slice(0, 10) < today)
      d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, day));
    return d.getUTCDate() === day ? d.toISOString().slice(0, 10) : null;
  }
  const delta = s.match(/\b(\d{1,3}) ngay\b/);
  if (delta) return shiftDay(today, Number(delta[1]));
  if (s.includes("cuoi thang"))
    return new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0))
      .toISOString()
      .slice(0, 10);
  if (s.includes("ngay mai")) return shiftDay(today, 1);
  if (s.includes("hom nay")) return today;
  const weekday = s.match(/\bthu ([2-7]|hai|ba|tu|nam|sau|bay)\b/);
  if (weekday || s.includes("chu nhat")) {
    const weekdayWords = ["hai", "ba", "tu", "nam", "sau", "bay"];
    const target = weekday
      ? (Number(weekday[1]) || weekdayWords.indexOf(weekday[1]) + 2) - 1
      : 0;
    return shiftDay(today, (target - new Date(today).getUTCDay() + 7) % 7 || 7);
  }
  return null;
}
/** Ledger parties named in a text, longest names first, non-overlapping, in reading order. */
export function partiesIn<T extends { id: string; name: string }>(
  text: string,
  parties: T[],
): T[] {
  // Full names match without accents; a bare name ("Tuấn") must keep its accents so
  // "tuần sau" is not read as Anh Tuấn.
  const words = (v: string) =>
    v
      .toLowerCase()
      .normalize("NFC")
      .replace(/[^\p{L}\d]+/gu, " ")
      .trim();
  const loose = " " + words(normalizeVi(text)) + " ";
  const strict = " " + words(text) + " ";
  const forms = parties
    .flatMap((p) => {
      const full = words(normalizeVi(p.name));
      const bare = words(stripHonorific(p.name));
      return [
        { p, form: full, s: loose },
        ...(bare !== words(p.name) && bare.length >= 3
          ? [{ p, form: bare, s: strict }]
          : []),
      ];
    })
    .sort((a, b) => b.form.length - a.form.length);
  const spans: { start: number; end: number; party: T }[] = [];
  for (const { p, form, s } of forms) {
    if (!form) continue;
    let from = 0;
    for (;;) {
      const i = s.indexOf(" " + form + " ", from);
      if (i < 0) break;
      const start = i + 1,
        end = start + form.length;
      if (!spans.some((x) => start < x.end && end > x.start))
        spans.push({ start, end, party: p });
      from = end;
    }
  }
  const seen = spans.sort((a, b) => a.start - b.start).map((x) => x.party);
  return seen.filter((p, i) => seen.indexOf(p) === i);
}
export function agentIntent(text: string): AgentToolName | null {
  const s = normalizeVi(text);
  if (/^(hoan tac|huy khoan|huy giao dich)/.test(s)) return "void_entry";
  if (/^(cap nhat|dat lai).*?(tien mat|ngan keo)/.test(s)) return "update_cash";
  if (/^(them|tao) (khach|ncc|nha cung cap)/.test(s)) return "create_party";
  // Sản phẩm MoMo (như Moni): tiền nhàn rỗi, kẹt tiền cần vốn/vay, nhận tiền qua QR.
  if (
    /(nhan roi|sinh loi|tui than tai|chung chi quy|vi tra sau|vay nhanh|ket tien|can von nhap|ma qr|loa bao|thoi tien le)/.test(s) ||
    (/\bmomo\b/.test(s) && /(san pham|co gi|nen dung|dung gi)/.test(s))
  )
    return "momo_products";
  if (
    /(nguon von|\bvon\b|khoan vay|lai vay|tien vay|du tien tra|du tien de tra|co du tien)/.test(
      s,
    )
  )
    return "get_capital";
  if (/^nhac\b/.test(s)) return "draft_reminder";
  if (/^(hen|tao loi hen|dat hen)\b/.test(s)) return "create_promise";
  if (
    /(ai hen|hen tra hom nay|can tra tuan|lich thu|lich tra|hom nay ai|den han|tuan nay can tra)/.test(
      s,
    )
  )
    return "list_due";
  if (
    /(so du|con bao nhieu|con thieu|hen (bao gio|khi nao)|bao gio tra|khi nao tra)/.test(
      s,
    )
  )
    return "get_party";
  if (/(tien dang co|ngan keo|tien mat)/.test(s)) return "get_cash";
  if (/tong ket tuan|tom tat tuan/.test(s)) return "get_weekly";
  if (/bao cao|tong quan/.test(s)) return "get_reports";
  if (/^(tim|tra cuu|danh sach)/.test(s)) return "find_party";
  // "<tên> hẹn trả 250.000 cuối tháng" is a promise, not a new sale.
  if (
    /\bhen\b(?:\s+\S+){0,4}?\s+(tra|thanh toan)\b/.test(s) &&
    !/\b(mua chiu|ban chiu|nhap|lay hang)\b/.test(s)
  )
    return "create_promise";
  if (
    /\b(ghi|mua chiu|ban chiu|nhap|tra|nhan tien|thanh toan|lay hang)\b/.test(
      s,
    ) ||
    // Vòng 16: "Con Nhi nợ 200k" — "nợ" kèm số tiền là lệnh ghi; "ai còn nợ" (không số) là câu hỏi.
    (/\bno\b/.test(s) && /\d/.test(s))
  )
    return "record_entry";
  return null;
}
/** Vòng 16: khách mới "Con Nhi"/"Thằng Tí" lưu tên "Nhi"/"Tí"; "Bé Na", "Chị Hằng" giữ nguyên. */
function casualName(name: string): string {
  const first = normalizeVi(name.trim().split(/\s+/)[0] ?? "");
  return ["con", "thang", "cai", "dua"].includes(first)
    ? stripHonorific(name)
    : name;
}
export function agentReply(reply: string, tool?: AgentToolName): AgentResponse {
  return {
    reply,
    actions: [],
    cards: [],
    toolsUsed: tool ? [tool] : [],
    suggestions: [],
    usedAi: false,
  };
}
export type AgentHints = {
  tool?: AgentToolName;
  partyName?: string;
  entryKind?: EntryKind;
};
export function mockAgent(
  req: AgentRequest,
  ctx: AgentContext,
  hints: AgentHints = {},
): AgentResponse {
  // "ghi tôi trả <NCC> 100k" = trả tiền hàng cho nhà cung cấp.
  const text = digitizeVi(req.messages.at(-1)?.text.trim() ?? "").replace(
      /^(?:ghi\s+)?(?:tôi\s+(?:đã\s+)?(?:trả|thanh toán)|trả)\s+(?:cho\s+)?(?!NCC\b|nhà cung cấp\b|tiền\b)/iu,
      "trả NCC ",
    ),
    s = normalizeVi(text);
  const extra = !hints.tool && mockSkill(text, ctx);
  if (extra) return extra;
  const tool = hints.tool ?? agentIntent(text);
  if (!tool) return agentReply("Bạn muốn xem sổ hay ghi một giao dịch?");
  const now = new Date(ctx.now),
    today = calendarToday(now);
  const result = agentReply("Đây là thông tin trong sổ.", tool);
  const write = [
    "create_party",
    "record_entry",
    "create_promise",
    "draft_reminder",
    "update_cash",
    "void_entry",
  ].includes(tool);
  if (write && ctx.viewer)
    return agentReply(
      "Bạn đang có quyền xem. Vui lòng nhờ chủ cửa hàng xác nhận thao tác này.",
      tool,
    );
  const parsed = fallbackParse(text, now);
  const date = agentDate(text, today);
  // "nhập chục cái dầu ăn …, tổng một triệu rưỡi": the total is the amount, not the item count.
  const amountText = (text.split(/\btổng(?:\s+cộng)?\b/iu)[1] ?? text).replace(
    /\d{4}-\d{2}-\d{2}/g,
    "",
  );
  // "vài chục nghìn" is a guess, not an amount: ask instead of writing 10.000đ.
  const vague = /\bvai\s+(?:chuc|muoi|tram|nghin|ngan|trieu|\d)/.test(normalizeVi(amountText));
  const amount = vague ? null : (spokenAmount(amountText) ?? parseAmountVi(amountText));
  if (write && /[-−]\s*\d/.test(amountText))
    return agentReply("Bạn kiểm tra lại số tiền giúp mình nhé.", tool);
  // Two clauses that each carry a write verb and an amount, but could not be split into
  // commands (e.g. an unknown name in one of them): never merge one's party with the other's amount.
  const clauses = s
    .split(/\s*(?:[;,]|\bva\b|\broi\b|\bxong\b)\s*/)
    .filter(
      (c) =>
        !/^(han|hen)\b/.test(c) &&
        /\b(mua chiu|ban chiu|tra|nhap|nhan|lay)\b/.test(c) &&
        /\d+(?:\.\d{3})+|\d+\s*(?:k|nghin|ngan|trieu|tr|dong|d)\b|\d{4,}/.test(c.replace(/\b(?:mung\s+)?\d+\s+(?:ngay|thang)\b/g, "")),
    );
  if (
    write &&
    (clauses.length >= 2 ||
      /(?:;|\bva\b|\broi\b)\s*(?:ghi|nhac|nhap|tra|them|nhan|hen)\b/.test(s))
  )
    return agentReply(
      "Bạn tách từng thao tác để mình ghi đúng đối tác và số tiền nhé.",
      tool,
    );
  // Vòng 16: chiều tiền. "Tôi/mình (còn) nợ X 2 triệu" hay "mình còn phải trả X" = mình còn phải
  // trả X (nhà cung cấp). "Nợ X 200k" không có chủ ngữ thì không đoán mà hỏi lại.
  const owe =
    /^(?:toi|minh|em|tao|chung toi|nha minh)\s+(?:con\s+|dang\s+|van\s+)*(?:no|phai tra)\s+/.exec(
      s,
    );
  const bareOwe = write && tool === "record_entry" && /^no\s+\S/.test(s);
  const kind = owe
    ? "purchase"
    : /^(nhan tien|thu tien)/.test(s)
      ? "payment"
      : /\b(nhap|tra ncc|tra nha cung cap|tra dai ly)\b/.test(s)
        ? /^tra/.test(s)
          ? "payout"
          : "purchase"
        : /\b(mua chiu|ban chiu)\b/.test(s)
          ? "credit"
          : parsed.kind;
  const supplier = kind === "purchase" || kind === "payout";
  let name =
    hints.partyName ??
    text
      .replace(
        /^(?:(?:ghi )?bán chịu (?:cho )?|ghi\s+|nhắc\s+|hẹn\s+|thêm (khách hàng|khách|nhà cung cấp|NCC)\s+|(?:nhận|thu) tiền (?:từ |của )?|trả (?:NCC|nhà cung cấp)\s+|số dư (?:của )?|tìm\s+)/iu,
        "",
      )
      .split(
        /\s+(?:đang\s|mua\s|lấy\s|nợ\s|còn nợ\s|mua chịu|đã trả|trả|thanh toán|hẹn|vào thứ|thứ\s+\d|cuối tháng|\d)/iu,
      )[0]
      .trim();
  const afterWords = (n: number) =>
    text.trim().split(/\s+/).slice(n).join(" ").split(/\s+\d/)[0].trim();
  if (!hints.partyName && owe)
    name = afterWords(owe[0].trim().split(/\s+/).length);
  else if (!hints.partyName && bareOwe) name = afterWords(1);
  else if (!hints.partyName && kind === "purchase")
    name = text
      .split(/\s+của\s+/iu)
      .at(-1)!
      .split(/\s+\d/)[0]
      .trim();
  const pool = ctx.parties.filter(
    (p) =>
      !write ||
      (tool === "record_entry" && supplier
        ? p.role === "supplier"
        : p.role === "customer"),
  );
  // Round 12: a ledger name said verbatim beats the word-pattern guess ("ghi thêm cho Cô Lan 20k").
  const mentioned = hints.partyName ? [] : partiesIn(text, pool);
  if (mentioned.length === 1) name = mentioned[0].name;
  const matches = matchCustomer(name, pool, pool.length);
  const exact = matches.filter(
    (p) =>
      normalizeVi(stripHonorific(p.name)) === normalizeVi(stripHonorific(name)),
  );
  let choices = exact.length ? exact : matches;
  let chosen = exact.length === 1 ? exact[0] : null;
  let ambiguous = exact.length > 1;
  // Vòng 16: "Nhi" khớp cả "Chị Nhi" lẫn "Nhi bán rau" → hỏi chọn, trừ khi đã nói đủ tên.
  const core = normalizeVi(stripHonorific(name));
  const namesakes = pool.filter((p) => {
    const n = normalizeVi(stripHonorific(p.name));
    return n === core || n.startsWith(core + " ");
  });
  if (
    chosen &&
    namesakes.length > 1 &&
    !normalizeVi(text).includes(normalizeVi(chosen.name))
  ) {
    chosen = null;
    choices = namesakes;
    ambiguous = true;
    // Show what was said ("Nhi"), never one namesake as if already picked.
    name = stripHonorific(
      namesakes.find((p) => normalizeVi(stripHonorific(p.name)) === core)
        ?.name ?? name,
    );
  }
  if (bareOwe && amount) {
    const who = chosen?.name ?? casualName(name);
    const r = agentReply(
      `Khoản ${formatVnd(amount)} với ${who} là bên nào chưa thanh toán vậy bạn?`,
      tool,
    );
    r.cards.push({
      type: "choices",
      question: r.reply,
      options: [
        `Ghi ${who} mua chịu ${formatVnd(amount)}`,
        `Mình còn phải trả ${who} ${formatVnd(amount)}`,
      ],
    });
    return r;
  }
  const sums = (title: string, rows: { label: string; amount: number }[]) =>
    result.cards.push({ type: "totals", title, rows });
  if (tool === "list_due") {
    const pay = /can tra|lich tra|nha cung cap|ncc/.test(s);
    const end = /tuan|7 ngay/.test(s) ? shiftDay(today, 6) : today;
    result.cards.push({
      type: "due_list",
      title: pay ? "Hạn trả tiền hàng" : "Khách hẹn thanh toán",
      items: (ctx.events ?? []).filter(
        (e) =>
          e.kind === (pay ? "pay" : "collect") &&
          e.date >= today &&
          e.date <= end,
      ),
    });
  } else if (tool === "get_party" || tool === "find_party") {
    for (const party of choices.slice(0, 8))
      result.cards.push({ type: "party", party });
    if (!choices.length) result.reply = "Chưa tìm thấy đối tác phù hợp.";
    if (choices.length > 1) result.reply = "Bạn muốn xem đối tác nào?";
  } else if (tool === "get_cash") {
    const cash = ctx.cash?.cash ?? 0,
      bank = ctx.cash?.bank ?? 0;
    sums("Tiền đang có", [
      { label: "Tiền mặt", amount: cash },
      { label: "Tài khoản", amount: bank },
    ]);
    // Moni-style: one line per figure, then a light remark (no emoji next to money).
    result.reply =
      "Tiền đang có trong sổ:\n" +
      `• Tiền mặt: ${formatVnd(cash)}\n• Tài khoản: ${formatVnd(bank)}\n• Tổng cộng: ${formatVnd(cash + bank)}\n` +
      (cash + bank > 0
        ? "Két với tài khoản đang “ấm” đấy, nhớ chừa tiền trả nhà cung cấp nhé."
        : "Két đang “trống trơn”, bạn cập nhật lại tiền đang có giúp mình nhé.");
  }
  else if (tool === "get_capital") {
    const c = ctx.capital;
    if (!c) return agentReply("Mình chưa đọc được nguồn vốn của sổ.", tool);
    const week = /(du tien|tuan nay|7 ngay|nha cung cap|ncc)/.test(s);
    result.reply = week
      ? weekCoverSentence(c)
      : c.sources.length
        ? c.sentence +
          (c.nextDue
            ? " Sắp đáo hạn: " +
              c.nextDue.label +
              " " +
              formatVnd(c.nextDue.amount) +
              (c.nextDue.days
                ? " sau " + c.nextDue.days + " ngày."
                : " hôm nay.")
            : "")
        : c.sentence;
    if (week)
      result.cards.push({
        type: "totals",
        title: "7 ngày tới",
        rows: [
          { label: "Tiền đang có", amount: c.week.cashOnHand, tone: "neutral" },
          { label: "Khách hẹn trả", amount: c.week.collect, tone: "in" },
          { label: "Cần trả NCC", amount: c.week.pay, tone: "out" },
          {
            label: c.week.gap >= 0 ? "Còn dư" : "Còn thiếu",
            amount: Math.abs(c.week.gap),
            tone: c.week.gap >= 0 ? "in" : "out",
          },
        ],
      });
    result.cards.push({
      type: "totals",
      title: "Nguồn vốn",
      rows: [
        { label: "Tổng vốn", amount: c.totalCapital, tone: "neutral" },
        { label: "Vay", amount: c.borrowed, tone: "out" },
        { label: "Lãi/tháng", amount: c.monthlyInterest, tone: "out" },
        {
          label: "Vốn lưu động",
          amount: c.workingCapital,
          tone: c.workingCapital >= 0 ? "in" : "out",
        },
      ],
    });
    result.suggestions = week
      ? ["Ai hẹn trả tuần này?", "Vốn của tôi đang bao nhiêu?"]
      : ["Tuần này có đủ tiền trả nhà cung cấp không?", "Hôm nay ai hẹn trả?"];
  } else if (tool === "get_weekly")
    sums("Tuần này", [
      { label: "Bán chịu", amount: ctx.weekly?.newCredit ?? 0 },
      { label: "Đã thu", amount: ctx.weekly?.collected ?? 0 },
    ]);
  else if (tool === "get_reports")
    sums(
      "Tổng quan",
      ["customer", "supplier"].map((role) => ({
        label: role === "customer" ? "Chưa thu" : "Cần trả",
        amount: ctx.parties
          .filter((p) => p.role === role)
          .reduce((n, p) => n + Math.max(0, p.balance), 0),
      })),
    );
  else {
    if (
      !date &&
      /\b(?:hen|han|ngay)\s+\d|\b\d{1,2}\/\d{1,2}/.test(s) &&
      ["record_entry", "create_promise"].includes(tool)
    )
      return agentReply("Bạn kiểm tra lại ngày hẹn nhé.", tool);
    const a: ProposedAction = {
      id:
        "mock-" +
        now.getTime() +
        "-" +
        Array.from(text).reduce(
          (h, c) => (Math.imul(31, h) + c.charCodeAt(0)) | 0,
          0,
        ),
      kind: "entry",
      title: "",
      lines: [],
      warnings: [],
      candidates: [],
      expiresAt: new Date(+now + 900000).toISOString(),
    };
    const label = chosen?.name ?? casualName(name);
    if (
      tool === "record_entry" ||
      tool === "create_promise" ||
      tool === "draft_reminder"
    ) {
      if (!name) return agentReply("Bạn muốn ghi cho đối tác nào?", tool);
      if (!chosen) {
        a.candidates = choices.map(({ id: partyId, name, role, balance }) => ({
          partyId,
          name,
          role,
          balance,
        }));
        a.warnings.push(
          choices.length
            ? "Hãy chọn đúng đối tác."
            : "Chưa tìm thấy đối tác. Hãy chọn hoặc tạo mới.",
        );
      }
      a.lines.push({ label: "Đối tác", value: label });
    }
    if (tool === "record_entry") {
      if (!amount) return agentReply("Bạn cho biết số tiền cần ghi nhé.", tool);
      const verb = {
        credit: "Ghi bán chịu",
        payment: "Nhận tiền",
        purchase: "Nhập hàng chịu",
        payout: "Trả tiền hàng",
      }[kind];
      a.title =
        kind === "credit"
          ? "Ghi " + label + " mua chịu " + formatVnd(amount)
          : verb + " cho " + label + " " + formatVnd(amount);
      a.entry = {
        kind,
        partyId: chosen?.id ?? null,
        partyName: label,
        role: supplier ? "supplier" : "customer",
        amount,
        note: null,
        dueDate: kind === "credit" || kind === "purchase" ? date : null,
      };
      if (
        chosen &&
        (kind === "payment" || kind === "payout") &&
        amount > chosen.balance
      )
        a.warnings.push(
          "Số tiền cao hơn số dư " + formatVnd(chosen.balance) + ".",
        );
    } else if (tool === "create_promise") {
      if (!date || !(amount ?? chosen?.balance))
        return agentReply("Bạn cho biết số tiền và ngày hẹn nhé.", tool);
      a.kind = "promise";
      a.title = "Hẹn thanh toán";
      a.promise = {
        customerId: chosen?.id ?? "",
        customerName: label,
        amount: amount ?? chosen!.balance,
        dueDate: date,
      };
    } else if (tool === "draft_reminder") {
      a.kind = "reminder";
      a.title = "Soạn lời nhắc";
      const balance = chosen?.balance ?? 0;
      const message =
        "Kính gửi " +
        label +
        ", cửa hàng xin nhắc quý khách thanh toán" +
        (amount || chosen ? " " + formatVnd(amount ?? balance) : "") +
        " khi thuận tiện.";
      a.reminder = {
        customerId: chosen?.id ?? "",
        customerName: label,
        tone: "gentle",
        message,
        balance,
      };
      a.lines.push({ label: "Nội dung", value: message });
    } else if (tool === "create_party") {
      const phone = text.match(/\b0\d{9}\b/)?.[0] ?? null;
      // "Thêm khách có tên (nguyên văn) là “…”": the quoted text is the name, verbatim.
      const quoted = text.match(/(?:tên|là)\s*[“"]([^”"]{1,60})[”"]/u)?.[1]?.trim();
      if (quoted) name = quoted;
      a.kind = "party";
      a.title = "Thêm đối tác";
      a.party = {
        role: /ncc|nha cung cap/.test(s) ? "supplier" : "customer",
        name,
        phone,
      };
      a.lines.push({ label: "Tên", value: name });
      if (phone) a.lines.push({ label: "Điện thoại", value: phone });
    } else if (tool === "update_cash") {
      const readCash = (part: string) =>
        /^0(?:\s*(?:d|dong))?$/.test(part.trim()) ? 0 : parseAmountVi(part);
      const cash = readCash(
          s.match(/tien mat\s+([^,;]+?)(?:\s+(?:va )?tai khoan|$)/)?.[1] ?? "",
        ),
        bank = readCash(s.split("tai khoan")[1] ?? "");
      if (cash === null || bank === null)
        return agentReply(
          "Bạn cho biết tiền mặt và tiền trong tài khoản nhé.",
          tool,
        );
      a.kind = "cash";
      a.title = "Cập nhật tiền đang có";
      a.cash = { cash, bank };
      a.lines = [
        { label: "Tiền mặt", value: formatVnd(cash) },
        { label: "Tài khoản", value: formatVnd(bank) },
      ];
    } else return agentReply("Bạn chọn giao dịch cần hủy trong sổ nhé.", tool);
    const value = a.entry?.amount ?? a.promise?.amount;
    if (value) a.lines.push({ label: "Số tiền", value: formatVnd(value) });
    if (date && (a.entry?.dueDate || a.promise)) {
      a.lines.push({ label: "Ngày hẹn", value: date });
      if (date < today) a.warnings.push("Ngày hẹn đã qua.");
    }
    result.actions = [a];
    result.reply = ambiguous
      ? `Sổ có ${a.candidates.length} người tên ${label}. Bạn chọn đúng người trong thẻ rồi xác nhận nhé.`
      : a.entry && !a.entry.partyId
        ? `${label} chưa có trong sổ, mình để sẵn tạo mới. Bạn kiểm tra rồi xác nhận nhé.`
        : "Bạn kiểm tra thông tin rồi xác nhận nhé.";
  }
  return result;
}
export const buildMockAgentResponse = mockAgent;
