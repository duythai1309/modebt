import { expect, it, vi } from "vitest";
import { answerChat } from "./chat";
import type { Ai } from "./client";
import type { ShopChatContext } from "@/lib/core/shop-chat";
import { drawer, profit } from "@/lib/core/finance";
function sampleChatContext(): ShopChatContext {
  return {
    shopName: "Tạp hóa Phú Lộc",
    today: "2026-11-29",
    totalOutstanding: 730000,
    totalPayable: 2650000,
    dueWithin7Days: 1450000,
    cash: drawer(1800000, 2400000, 2650000, 1450000, 0.1, "2026-11-29"),
    profit: profit(
      "2026-11",
      { revenue: 62400000, cogs: 53000000, expenses: 3100000 },
      null,
    ),
    cashflow: [],
    parties: [
      {
        id: "coffee",
        name: "Quán cà phê Góc Phố",
        role: "customer",
        balance: 330000,
        reason: "Lỡ hẹn 2 lần",
      },
    ],
    dueSoon: [],
    weekly: {
      weekStart: "2026-11-23",
      weekEnd: "2026-11-29",
      collected: 0,
      newCredit: 0,
      paidSuppliers: 0,
    },
  };
}
it("falls back for the four questions using sample shop figures", async () => {
  const ctx = sampleChatContext();
  expect(
    (
      await answerChat(
        [{ role: "user", content: "Tháng này tiệm lời bao nhiêu?" }],
        ctx,
        null,
      )
    ).answer,
  ).toContain("6.300.000");
  expect(
    (
      await answerChat(
        [{ role: "user", content: "Tuần này cần trả nhà cung cấp bao nhiêu?" }],
        ctx,
        null,
      )
    ).answer,
  ).toContain("1.450.000");
  const buy = await answerChat(
    [{ role: "user", content: "Nhập thêm 8 triệu bánh kẹo Tết được không?" }],
    ctx,
    null,
  );
  expect(buy.askBuy).toMatchObject({
    verdict: "partial",
    suggestedAmount: 3000000,
  });
  expect(buy.usedAi).toBe(false);
  expect(
    (
      await answerChat(
        [{ role: "user", content: "Hôm nay nên nhắc khách nào?" }],
        ctx,
        null,
      )
    ).links[0].href,
  ).toContain("/customers/");
});
it("sends context to AI and resolves only real link IDs", async () => {
  const create = vi.fn().mockResolvedValue({
    output_text: JSON.stringify({
      answer: "**Mình** thấy tiệm có 4.200.000đ.",
      linkIds: ["cashflow", "missing", "coffee"],
      suggestions: ["Khách nào cần nhắc?", "Lời tháng này?"],
    }),
  });
  const result = await answerChat(
    [{ role: "user", content: "Tiền đang có?" }],
    sampleChatContext(),
    { model: "fake", client: { responses: { create } } } as unknown as Ai,
  );
  expect(JSON.stringify(create.mock.calls)).toContain("4200000");
  expect(result.links.map((l) => l.href)).toEqual([
    "/cashflow",
    "/customers/coffee",
  ]);
  expect(result.answer).not.toContain("**");
  expect(result.usedAi).toBe(true);
});
it("uses safe fallback for banned wording, malformed AI and upstream errors", async () => {
  for (const output of [
    JSON.stringify({
      answer: "Chủ tiệm đang nợ tiền",
      linkIds: ["coffee"],
      suggestions: ["Tiền đang có?", "Lời tháng này?"],
    }),
    "bad",
  ]) {
    const ai = {
      model: "fake",
      client: {
        responses: {
          create: vi.fn().mockResolvedValue({ output_text: output }),
        },
      },
    } as unknown as Ai;
    const result = await answerChat(
      [{ role: "user", content: "Khách nào nên nhắc?" }],
      sampleChatContext(),
      ai,
    );
    expect(result.usedAi).toBe(false);
    expect(result.answer).not.toContain("nợ");
  }
  const unknown = await answerChat(
    [{ role: "user", content: "Thời tiết hôm nay?" }],
    sampleChatContext(),
    null,
  );
  expect(unknown.answer).toContain("Mình chưa trả lời được câu này");
});

it("falls back on upstream rejection and preserves deterministic purchase numbers", async () => {
  const ai = {
    model: "fake",
    client: {
      responses: {
        create: vi.fn().mockRejectedValue(new Error("unavailable")),
      },
    },
  } as unknown as Ai;
  const response = await answerChat(
    [{ role: "user", content: "đặt hàng 8 triệu" }],
    sampleChatContext(),
    ai,
  );
  expect(response.askBuy?.suggestedAmount).toBe(3000000);
  expect(response.usedAi).toBe(false);
});
