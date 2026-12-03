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
      topic: "shop",
      answer: "**Mình** thấy tiệm có 4.200.000đ.",
      linkIds: ["cashflow", "reports", "missing", "import", "coffee"],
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
    "/so",
    "/customers/coffee",
  ]);
  expect(result.answer).not.toContain("**");
  expect(result.usedAi).toBe(true);
});
it("uses safe fallback for banned wording, malformed AI and upstream errors", async () => {
  for (const output of [
    JSON.stringify({
      topic: "shop",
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
it("gives the model dd/mm dates but keeps ISO dates in the askBuy card", async () => {
  const create = vi.fn().mockResolvedValue({
    output_text: JSON.stringify({
      topic: "shop",
      answer: "Anh/chị chưa nên nhập đủ ngay.",
      linkIds: [],
      suggestions: ["Lời tháng này?", "Khách nào cần nhắc?"],
    }),
  });
  const ctx = {
    ...sampleChatContext(),
    cashflow: [{ date: "2026-12-02", inflow: 0, outflow: 600000 }],
    dueSoon: [
      {
        dueDate: "2026-12-02",
        amount: 600000,
        supplierId: "s1",
        supplierName: "Đại lý nước giải khát Thành Công",
      },
    ],
  };
  const result = await answerChat(
    [{ role: "user", content: "Nhập thêm 8 triệu bánh kẹo Tết được không?" }],
    ctx,
    { model: "fake", client: { responses: { create } } } as unknown as Ai,
  );
  const input = JSON.parse(create.mock.calls[0][0].input);
  expect(input.context.today).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  expect(input.context.cashflow[0].date).toBe("02/12");
  expect(input.context.dueSoon[0].dueDate).toBe("02/12");
  expect(result.askBuy?.cashflow[0].date).toBe("2026-12-02");
});

it("returns the same eligible offer for the exact purchase follow-up with and without AI", async () => {
  const messages = [
    {
      role: "user" as const,
      content: "Nhập thêm 8 triệu bánh kẹo Tết được không?",
    },
    { role: "assistant" as const, content: "Nên nhập trước 3 triệu." },
    { role: "user" as const, content: "Nếu tôi vẫn muốn nhập hàng thì sao" },
  ];
  const create = vi.fn().mockResolvedValue({
    output_text: JSON.stringify({
      topic: "shop",
      answer: "Anh/chị có thể cân nhắc chia đợt nhập.",
      linkIds: ["cashflow"],
      suggestions: ["Khách nào cần nhắc?", "Lời tháng này?"],
    }),
  });
  const ai = {
    model: "fake",
    client: { responses: { create } },
  } as unknown as Ai;
  for (const client of [null, ai]) {
    const reply = await answerChat(messages, sampleChatContext(), client);
    expect(reply.offers).toMatchObject([
      { id: "paylater", name: "Ví Trả Sau", amount: 5000000 },
    ]);
    expect(reply.answer).toContain("Ví Trả Sau");
    expect(reply.usedAi).toBe(client !== null);
  }
  expect(JSON.parse(create.mock.calls[0][0].input).offers[0].name).toBe(
    "Ví Trả Sau",
  );
});
it("only returns savings for idle cash questions and never offers with an unrelated topic", async () => {
  const ctx = sampleChatContext();
  ctx.cash = { ...ctx.cash, total: 6000000 };
  expect(
    (
      await answerChat(
        [{ role: "user", content: "Tiền dư trong ngăn kéo nên làm gì?" }],
        ctx,
        null,
      )
    ).offers,
  ).toMatchObject([{ id: "savings", name: "Túi Thần Tài" }]);
  expect(
    (
      await answerChat(
        [{ role: "user", content: "Hôm nay nên nhắc khách nào?" }],
        ctx,
        null,
      )
    ).offers,
  ).toEqual([]);
  expect(
    (
      await answerChat(
        [
          {
            role: "user",
            content: "Nhập hàng 8 triệu, tôi không muốn trả sau",
          },
        ],
        ctx,
        null,
      )
    ).offers,
  ).toEqual([]);
  expect(
    (
      await answerChat(
        [{ role: "user", content: "Nhập 8 triệu" }],
        { ...ctx, profit: { ...ctx.profit, profit: null } },
        null,
      )
    ).offers,
  ).toEqual([]);
});

it("uses the rule-based offer when AI invents product rates or limits", async () => {
  const ai = {
    model: "fake",
    client: {
      responses: {
        create: vi.fn().mockResolvedValue({
          output_text: JSON.stringify({
            topic: "shop",
            answer: "Ví Trả Sau có lãi suất 0% và hạn mức 20 triệu.",
            linkIds: [],
            suggestions: ["Nhập thêm bao nhiêu?", "Lịch trả tuần này?"],
          }),
        }),
      },
    },
  } as unknown as Ai;
  const reply = await answerChat(
    [{ role: "user", content: "Nhập thêm 8 triệu bánh kẹo Tết" }],
    sampleChatContext(),
    ai,
  );
  expect(reply.usedAi).toBe(false);
  expect(reply.answer).not.toContain("%");
  expect(reply.offers[0].note).toContain(
    "Điều kiện do MoMo và đối tác quyết định",
  );
});

it("answers capital questions from the computed summary without a key (vòng 11)", async () => {
  const { capitalSummary } = await import("@/lib/core/capital");
  const ctx = {
    ...sampleChatContext(),
    capital: capitalSummary(
      [
        { id: "o", kind: "owner", label: "Vốn tự có", amount: 30_000_000, monthlyRate: null, dueDate: null, note: null, updatedAt: "2026-11-29T00:00:00Z" },
        { id: "v", kind: "family", label: "Chị Hai", amount: 10_000_000, monthlyRate: 1, dueDate: null, note: null, updatedAt: "2026-11-29T00:00:00Z" },
      ],
      { cash: 1_000_000, bank: 1_650_000, totalPayable: 2_650_000, totalOutstanding: 730_000, dueWithin7Days: 1_450_000, collectWithin7Days: 120_000 },
      "2026-11-29",
    ),
  };
  const vốn = await answerChat([{ role: "user", content: "Vốn của tôi đang bao nhiêu?" }], ctx, null);
  expect(vốn.answer).toBe(
    "Tổng vốn 40.000.000đ, 75% tự có, lãi ước tính 100.000đ/tháng. Tiền đang có đủ 100% số phải trả, vốn lưu động 730.000đ.",
  );
  expect(vốn.links).toEqual([{ label: "Xem nguồn vốn", href: "/so#nguon-von" }]);
  const đủ = await answerChat([{ role: "user", content: "Có đủ tiền trả nhà cung cấp tuần này không?" }], ctx, null);
  expect(đủ.answer).toMatch(/^Tiền đang có 2\.650\.000đ cộng khách hẹn trả 120\.000đ, cần trả 1\.450\.000đ trong 7 ngày tới — đủ, còn dư 1\.320\.000đ\./);
  expect(đủ.answer).not.toMatch(/nợ|khoản vay/);
});

it("fallback financial answers only point to surviving web pages", async () => {
  for (const question of [
    "Tiền đang có?",
    "Tháng này lời bao nhiêu?",
    "Tuần này cần trả nhà cung cấp bao nhiêu?",
  ]) {
    const answer = await answerChat(
      [{ role: "user", content: question }], sampleChatContext(), null,
    );
    expect(answer.links.length).toBeGreaterThan(0);
    expect(answer.links.every((link) =>
      !/^\/(reports|import|cashflow)(?:[/?#]|$)/.test(link.href),
    )).toBe(true);
  }
});
