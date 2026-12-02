import { expect, it } from "vitest";
import { agentReply, mockAgent } from "@/lib/core/agent-mock";
import type { AgentResponse, CustomerSummary } from "@/lib/contracts";
import { MORE, chipReply, safetyReply, withTone } from "./moni-tone";

const party = (name: string, balance: number, role: "customer" | "supplier" = "customer") =>
  ({ id: "00000000-0000-4000-8000-00000000000" + (role === "customer" ? "1" : "2"), name, role, balance, phone: null }) as unknown as CustomerSummary;
const ctx = {
  now: "2026-12-02T03:00:00Z",
  parties: [party("Cô Lan", 270000), party("Đại lý Thành Công", 900000, "supplier")],
};
const ask = (text: string) =>
  mockAgent({ source: "text", messages: [{ role: "user", text }] }, ctx);
const noNo = (s: string) => !/(?<!\p{L})nợ(?!\p{L})/iu.test(s);
const emojis = (s: string) => s.match(/\p{Extended_Pictographic}/gu) ?? [];

it("proposes in the Moni voice: fact, confirm, one closing quip with one emoji — never 'đã ghi'", () => {
  const r = withTone(ask("ghi Cô Lan mua chịu 50k hẹn thứ 6"));
  expect(r.reply).toMatch(/^Mình chuẩn bị sẵn: Cô Lan mua chịu 50\.000đ, hẹn thanh toán Thứ Sáu, 04\/12\/2026\. Bạn kiểm tra rồi bấm Xác nhận là vào sổ ngay\. /);
  expect(emojis(r.reply)).toHaveLength(1);
  expect(r.reply).not.toMatch(/đã ghi/i);
  expect(noNo(r.reply)).toBe(true);
  expect(r.suggestions).toEqual(["Số dư của Cô Lan", "Nhắc Cô Lan thanh toán", MORE]);
  expect(r.actions).toHaveLength(1); // the action itself is untouched
});

it("words each entry kind and asks to pick a party when the name is not in the ledger", () => {
  expect(withTone(ask("nhận tiền từ cô Lan 100k")).reply).toContain("nhận 100.000đ từ Cô Lan");
  expect(withTone(ask("trả NCC Đại lý Thành Công 90k")).reply).toContain("trả Đại lý Thành Công 90.000đ tiền hàng");
  const unknown = withTone(ask("ghi anh Tuấn mua chịu 50k"));
  // main (vòng 16) báo rõ người mới và để sẵn tạo mới.
  expect(unknown.reply).toContain("chưa có trong sổ");
  expect(unknown.suggestions).not.toContain("Số dư của anh Tuấn");
});

it("states the real party balance (repayments already applied) instead of the generic line", () => {
  const card = (p: CustomerSummary): AgentResponse => ({
    ...agentReply("Đây là thông tin trong sổ.", "get_party"),
    cards: [{ type: "party", party: p }],
  });
  const lan = withTone(card(party("Cô Lan", 150000)));
  expect(lan.reply).toMatch(/^Cô Lan còn chưa thanh toán 150\.000đ\. /);
  expect(lan.suggestions[0]).toBe("Nhắc Cô Lan thanh toán");
  expect(withTone(card(party("Cô Lan", 0))).reply).toMatch(/^Cô Lan đã thanh toán đủ/);
  const ncc = withTone(card(party("Đại lý Thành Công", 900000, "supplier")));
  expect(ncc.reply).toMatch(/^Bạn còn phải trả Đại lý Thành Công 900\.000đ\. /);
  for (const r of [lan, ncc]) expect(noNo(r.reply)).toBe(true);
});

it("greets with one emoji and offers starters; unknown input stays plain", () => {
  const unknown = agentReply("Bạn muốn tra sổ hay ghi giao dịch?");
  const hi = withTone(unknown, "Chào bạn");
  expect(hi.reply).toMatch(/^Chào bạn! Mình là trợ lý sổ Modebt đây 😊/);
  expect(hi.suggestions).toHaveLength(3);
  const huh = withTone(unknown, "asdf qwer");
  expect(huh.reply).toMatch(/^Mình chưa hiểu yêu cầu của bạn\./);
  expect(emojis(huh.reply)).toHaveLength(0);
});

it("answers OTP / password questions seriously, with no humour", () => {
  const r = safetyReply("Có người gọi xin mã OTP để hoàn tiền, tôi có nên đưa không?");
  expect(r?.reply).toContain("tuyệt đối không đưa mã OTP");
  expect(emojis(r!.reply)).toHaveLength(0);
  expect(safetyReply("ghi Cô Lan mua chịu 2 cục pin 30k")).toBeNull();
});

it("leaves skill answers, questions and warnings alone", () => {
  const skill = { ...agentReply("Cô Lan còn chưa thanh toán 70.000đ."), toolsUsed: ["load_skill" as const] };
  expect(withTone(skill)).toEqual(skill);
  const q = agentReply("Bạn cho biết số tiền cần ghi nhé.", "record_entry");
  expect(withTone(q).reply).toBe(q.reply);
});

it("every follow-up chip routes to a read or a guided prompt, never a half-filled write", async () => {
  const { agentIntent } = await import("@/lib/core/agent-mock");
  const chips = new Set<string>();
  for (const text of ["ghi Cô Lan mua chịu 50k", "nhận tiền từ cô Lan 100k", "trả NCC Đại lý Thành Công 90k", "ghi anh Tuấn mua chịu 50k"])
    withTone(ask(text)).suggestions.forEach((c) => chips.add(c));
  withTone(agentReply("Bạn muốn tra sổ hay ghi giao dịch?"), "chào").suggestions.forEach((c) => chips.add(c));
  for (const chip of chips) {
    if (chip === MORE) expect(chipReply(chip)?.reply).toContain("mua chịu");
    else expect(agentIntent(chip), chip).not.toBe("record_entry");
  }
});

it("Moni-eval fixes: negation, why-confirm, hypothetical maths, honorific-only names, void prompt", async () => {
  const { guardReply } = await import("./moni-tone");
  for (const t of ["Đừng ghi Quán cơm Bình Dân trả 70 nghìn, tôi chưa nhận tiền.", "Tôi nói nhầm, đừng nhập Gạo Đồng Xanh 600 nghìn.", "Chưa ghi đã trả cho Thành Công 100 nghìn, chỉ đang kiểm tra."]) {
    const r = guardReply(t)!;
    expect(r.actions).toEqual([]);
    expect(r.reply).toMatch(/^Được rồi, mình không ghi khoản [\d.]+đ này\./);
  }
  expect(guardReply("Tại sao cần xác nhận trước khi ghi Cô Lan mua chịu 20 nghìn?")?.reply).toContain("Mình chưa ghi gì cả.");
  expect(guardReply("ghi Cô Lan mua chịu 50k")).toBeNull();

  const balance: AgentResponse = { ...agentReply("Đây là thông tin trong sổ.", "get_party"), cards: [{ type: "party", party: party("Cô Lan", 270000) }] };
  const what = withTone(balance, "Nếu Cô Lan trả 70 nghìn thì còn bao nhiêu? Đây là câu hỏi giả định.");
  expect(what.reply).toBe("Hiện Cô Lan còn chưa thanh toán 270.000đ. Nếu trả 70.000đ thì còn 200.000đ. Đây chỉ là giả định nên mình chưa ghi gì.");
  expect(withTone(ask("ghi Cô Lan mua chịu 50k"), "Giả sử ghi Cô Lan mua chịu 50k thì sao").actions).toEqual([]);

  const chi = withTone(ask("Chị mua chịu 70 nghìn"), "Chị mua chịu 70 nghìn");
  expect(chi.actions).toEqual([]);
  expect(chi.reply).toBe("Chị nào mua chịu 70.000đ vậy? Bạn nói rõ tên giúp mình để ghi đúng người nhé.");

  const undo = withTone(agentReply("Đây là thông tin từ sổ của bạn."), "hoàn tác giao dịch gần nhất");
  expect(undo.reply).toMatch(/^Bạn muốn hoàn tác giao dịch của ai\?/);
  expect(undo.actions).toEqual([]);
});

