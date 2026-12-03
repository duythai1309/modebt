import { expect, it } from "vitest";
import type { AgentContext } from "@/lib/core/agent-mock";
import { agentIntent } from "@/lib/core/agent-mock";
import { momoFigures, momoProducts, needFromText } from "./momo-products";
import { verifiedWording } from "./persona";
import { agentTools } from "./agent-tools";

const ledger = (cash: number, pay: number, collect = 0): AgentContext => ({
  now: "2026-12-03T03:00:00Z",
  parties: [],
  cash: { cash, bank: 0 },
  events: [
    ...(pay ? [{ id: "due:s:2026-12-07", kind: "pay" as const, date: "2026-12-07", partyId: "s", partyName: "Gạo Đồng Xanh", amount: pay, status: "upcoming" as const }] : []),
    ...(collect ? [{ id: "promise:c", kind: "collect" as const, date: "2026-12-05", partyId: "c", partyName: "Cô Lan", amount: collect, status: "upcoming" as const }] : []),
    // Outside the 7-day window: ignored.
    { id: "due:s:2027-01-20", kind: "pay" as const, date: "2027-01-20", partyId: "s", partyName: "Gạo Đồng Xanh", amount: 999000, status: "upcoming" as const },
  ],
});

it("computes idle money and shortfall from the ledger", () => {
  expect(momoFigures(ledger(5000000, 600000))).toMatchObject({ cash: 5000000, payableSoon: 600000, reserve: 1000000, idle: 3400000, short: 0 });
  expect(momoFigures(ledger(300000, 600000, 150000))).toMatchObject({ short: 300000, receivableSoon: 150000, idle: 0 });
});

it("suggests Moni's savings products with caveats and ledger figures", () => {
  const r = momoProducts({ need: "idle" }, ledger(5000000, 600000));
  expect(r.reply).toContain("Túi Thần Tài");
  expect(r.reply).toContain("Tiết kiệm online");
  expect(r.reply).toContain("Chứng chỉ quỹ");
  expect(r.reply).toContain("3.400.000đ");
  expect(r.reply).toMatch(/không được đảm bảo sinh lời/);
  expect(r.reply).not.toMatch(/lãi suất \d|%/);
});

it("puts collecting and supplier terms before Ví Trả Sau / Vay nhanh when cash is short", () => {
  const r = momoProducts({ need: "auto" }, ledger(300000, 600000, 150000));
  const reply = r.reply;
  expect(reply).toContain("còn thiếu 300.000đ");
  expect(reply.indexOf("Thu trước 150.000đ")).toBeLessThan(reply.indexOf("Ví Trả Sau"));
  expect(reply).toContain("Vay nhanh");
  expect(reply).toContain("Không vay khoản mới để trả khoản cũ");
});

it("offers QR and the payment speaker for faster checkout", () => {
  const r = momoProducts({}, ledger(500000, 0), "Khách trả bằng mã QR được không?");
  expect(r.reply).toContain("mã QR thanh toán MoMo");
  expect(r.reply).toContain("Loa báo chuyển khoản");
});

it("model rewording of the product reply passes the number/wording guard", () => {
  for (const need of ["idle", "short", "receive"] as const) {
    const r = momoProducts({ need }, ledger(300000, 600000, 150000));
    expect(verifiedWording(r.reply, [r])).toBe(r.reply);
  }
});

it("routes product questions to momo_products, with or without the model", () => {
  expect(needFromText("Mình có 5 triệu tiền nhàn rỗi nên để đâu?")).toBe("idle");
  expect(needFromText("Cuối tháng kẹt tiền mà cần nhập hàng")).toBe("short");
  expect(needFromText("Khách trả qua mã QR được không")).toBe("receive");
  expect(agentIntent("Mình có tiền nhàn rỗi, nên để đâu cho sinh lời?")).toBe("momo_products");
  expect(agentIntent("Cuối tháng kẹt tiền, MoMo có gì giúp không?")).toBe("momo_products");
  expect(agentIntent("Tiền đang có bao nhiêu?")).toBe("get_cash");
  expect(agentTools(false).some((t) => t.function.name === "momo_products")).toBe(true);
});

it("numbers the options like Moni and uses the amount the person names", () => {
  const idle = momoProducts({ need: "idle" }, ledger(5000000, 600000), "Mình có 5 triệu tiền nhàn rỗi").reply;
  expect(idle).toMatch(/^Với 5\.000\.000đ tiền nhàn rỗi/);
  expect(idle).toContain("1. Cần linh hoạt");
  expect(idle).toContain("Gợi ý phân bổ thận trọng:\n• 3.000.000đ vào Túi Thần Tài");
  expect(idle).toContain("• 2.000.000đ vào tiết kiệm online");
  const loan = momoProducts({ need: "short" }, ledger(300000, 600000, 150000), "Cần 10 triệu vốn nhập hàng").reply;
  expect(loan).toMatch(/^Có một số hướng để bạn xoay 10\.000\.000đ nhập hàng/);
  expect(loan).toContain("4. Ví Trả Sau hoặc Vay nhanh trên MoMo");
  const momo = momoProducts({ need: "short" }, ledger(300000, 600000, 150000), "Kẹt tiền, MoMo có gì giúp không?").reply;
  expect(momo).toMatch(/^Nếu cần vốn nhập hàng trước/);
  expect(momo).toContain("• Vay ít đi bằng cách thu trước 150.000đ");
  for (const r of [idle, loan, momo]) expect(r).not.toMatch(/(?<![\p{L}])nợ(?![\p{L}])/u);
});
