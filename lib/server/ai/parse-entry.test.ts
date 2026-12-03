import { expect, it, vi } from "vitest";
import { fallbackParse, parseEntry } from "./parse-entry";
import { getAi, type Ai } from "./client";
it("parses Vietnamese voice fallback without treating quantities as money", () => {
  expect(fallbackParse("chị Lan lấy 2 gói mì 1 thùng nước 85k")).toMatchObject({
    customerName: "chị Lan",
    kind: "credit",
    amount: 85000,
  });
  expect(fallbackParse("anh Tuấn trả 200k")).toMatchObject({
    customerName: "anh Tuấn",
    kind: "payment",
    amount: 200000,
  });
  expect(fallbackParse("chị Trà lấy mì").kind).toBe("credit");
});
it("falls back without keys and orders candidate names", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("OPENAI_MODEL", "");
  expect(getAi()).toBeNull();
  const r = await parseEntry(
    "chị Lan lấy 85k",
    [
      { id: "2", name: "Lan Anh" },
      { id: "1", name: "Chị Lan" },
    ],
    null,
  );
  expect(r.usedAi).toBe(false);
  expect(r.candidates[0].id).toBe("1");
  vi.unstubAllEnvs();
});
it("validates AI output, warns on item totals and redacts phone numbers", async () => {
  const create = vi
    .fn()
    .mockResolvedValue({
      output_text: JSON.stringify({
        customerName: "Lan",
        kind: "credit",
        items: [{ name: "Mì", qty: 2, unitPrice: 10000 }],
        amount: 85000,
        confidence: 0.9,
      }),
    });
  const ai = {
    client: { responses: { create } },
    model: "fake",
  } as unknown as Ai;
  const r = await parseEntry("chị Lan 0901234567 lấy 85k", [], ai);
  expect(r.usedAi).toBe(true);
  expect(r.warnings[0]).toContain("20.000đ");
  expect(JSON.stringify(create.mock.calls)).not.toContain("0901234567");
  create.mockResolvedValue({ output_text: '{"kind":"fake"}' });
  expect((await parseEntry("Lan lấy 85k", [], ai)).usedAi).toBe(false);
});

it("computes fractional quantities as exact integer VND", async () => {
  const ai = {
    client: {
      responses: {
        create: vi
          .fn()
          .mockResolvedValue({
            output_text: JSON.stringify({
              customerName: "Lan",
              kind: "credit",
              items: [{ name: "Gạo", qty: 0.07, unitPrice: 100 }],
              amount: 7,
              confidence: 0.9,
            }),
          }),
      },
    },
    model: "fake",
  } as unknown as Ai;
  expect((await parseEntry("Lan lấy gạo", [], ai)).warnings).toEqual([]);
});

it("keeps purchase due dates at the Vietnam date boundary", () => {
  expect(fallbackParse("nhập của đại lý Thành Công 600k hẹn 15 ngày", new Date("2026-11-29T18:00:00Z"))).toMatchObject({
    kind: "purchase", amount: 600000, dueDate: "2026-12-15",
  });
});
it("does not return a purchase due date when AI classifies a payout", async () => {
  const ai = { client: { responses: { create: vi.fn().mockResolvedValue({ output_text: JSON.stringify({
    kind: "payout", customerName: "Thành Công", items: [], amount: 600000, confidence: 0.9,
  }) }) } }, model: "fake" } as unknown as Ai;
  expect((await parseEntry("nhập của đại lý Thành Công 600k hẹn 15 ngày", [], ai)).parsed.dueDate).toBeUndefined();
});
it("gives the AI the shop's party names and matches misheard speech", async () => {
  const create = vi.fn().mockResolvedValue({
    output_text: JSON.stringify({
      customerName: null,
      kind: "payment",
      items: [{ name: "Ăn cơm bìm dân", qty: 1, unitPrice: 70000 }],
      amount: 70000,
      confidence: 0.61,
      dueDate: null,
    }),
  });
  const ai = { client: { responses: { create } }, model: "fake" } as unknown as Ai;
  const parties = [
    { id: "a", name: "Quán cà phê Góc Phố", role: "customer" as const },
    { id: "b", name: "Quán cơm Bình Dân", role: "customer" as const },
    { id: "s", name: "Nhà phân phối mì Sao Mai", role: "supplier" as const },
  ];
  const r = await parseEntry("Ăn cơm bìm dân trả bảy mươi nghìn.", parties, ai);
  const sent = JSON.stringify(create.mock.calls[0][0]);
  expect(sent).toContain("Quán cơm Bình Dân");
  expect(sent).toContain("Nhà phân phối mì Sao Mai");
  expect(r.candidates[0]).toEqual({ id: "b", name: "Quán cơm Bình Dân" });
});
it("does not guess a partner from one generic shared word", async () => {
  const create = vi.fn().mockResolvedValue({
    output_text: JSON.stringify({
      customerName: null,
      kind: "payment",
      items: [],
      amount: 50000,
      confidence: 0.4,
      dueDate: null,
    }),
  });
  const ai = { client: { responses: { create } }, model: "fake" } as unknown as Ai;
  const r = await parseEntry(
    "quán trả 50 nghìn",
    [
      { id: "a", name: "Quán cà phê Góc Phố", role: "customer" as const },
      { id: "b", name: "Quán cơm Bình Dân", role: "customer" as const },
    ],
    ai,
  );
  expect(r.candidates).toEqual([]);
});

it("keeps a credit sale when the sentence ends with the pay-back time", () => {
  const credit = [
    "Chị Ngọc lấy 2 thùng mì 250 nghìn, cuối tuần trả",
    "Chị Lan mua 2 thùng bia 300k mai trả",
    "Anh Hải nợ 150k hẹn thứ 7 trả",
  ];
  for (const t of credit) expect(fallbackParse(t).kind, t).toBe("credit");
  const payment = [
    "Chị Ngọc trả 250 nghìn",
    "Chị Ngọc đã trả 100k",
    "Anh Hải chuyển khoản 200k",
    "Chị Lan lấy hàng hôm trước, hôm nay đã trả 300k",
  ];
  for (const t of payment) expect(fallbackParse(t).kind, t).toBe("payment");
});
