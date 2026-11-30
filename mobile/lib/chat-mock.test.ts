import { it, expect } from "vitest";
import { createMobileMock } from "./mock";
import { CHAT_PROMPTS } from "./chat";
const now = () => new Date("2026-11-29T05:00:00Z");
const q = (content: string) => ({
  messages: [{ role: "user" as const, content }],
});
it("answers the four prompts using current shop data, with native-mappable links", async () => {
  const m = createMobileMock(now);
  await m.seedDemo();
  const answers = await Promise.all(CHAT_PROMPTS.map((s) => m.chat(q(s))));
  expect(answers[0].answer).toContain("Quán cà phê Góc Phố: 330.000đ");
  expect(answers[0].links[0].href).toMatch(/^\/customers\//);
  expect(answers[1].answer).toContain("1.450.000đ");
  expect(answers[1].links[0].href).toMatch(/^\/suppliers\//);
  expect(answers[2].askBuy).toMatchObject({
    requestedAmount: 8000000,
    suggestedAmount: 3000000,
  });
  expect(answers[3].answer).toContain("6.300.000đ");
  for (const a of answers) {
    expect(a.answer).not.toMatch(/nợ|\*\*/iu);
    expect(a.usedAi).toBe(false);
    expect(a.suggestions.length).toBeGreaterThanOrEqual(2);
    expect(a.suggestions.length).toBeLessThanOrEqual(3);
  }
});
it("reflects changes instead of repeating sample amounts and explains missing data", async () => {
  const m = createMobileMock(now);
  expect((await m.chat(q(CHAT_PROMPTS[3]))).answer).toContain(
    "chưa có số liệu",
  );
  await m.seedDemo();
  const coffee = (await m.listCustomers()).find(
    (c) => c.name === "Quán cà phê Góc Phố",
  )!;
  await m.createEntry({
    customerId: coffee.id,
    kind: "payment",
    amount: 330000,
  });
  expect((await m.chat(q(CHAT_PROMPTS[0]))).answer).not.toContain(
    "Quán cà phê Góc Phố",
  );
  await m.updateCash({ cash: 100, bank: 200 });
  expect((await m.chat(q("Tiền trong ngăn kéo?"))).answer).toContain("300đ");
  expect((await m.chat(q("Đội bóng nào vô địch?"))).answer).toContain(
    "Mình chưa trả lời được",
  );
});
it("rejects out-of-contract history instead of silently dropping questions", async () => {
  const m = createMobileMock(now);
  await expect(
    m.chat({
      messages: Array.from({ length: 21 }, () => ({
        role: "user" as const,
        content: "Câu hỏi",
      })),
    }),
  ).rejects.toThrow();
  await expect(
    m.chat({ messages: [{ role: "assistant", content: "Hỏi" }] }),
  ).rejects.toThrow("Tin cuối");
});
it("keeps the latest user stock amount for the follow-up without borrowing unrelated amounts", async () => {
  const m = createMobileMock(now);
  await m.seedDemo();
  const first = await m.chat(q("Nhập 8 triệu bánh kẹo Tết được không?"));
  expect(first.offers).toMatchObject([{ id: "paylater", amount: 5000000 }]);
  const next = await m.chat({
    messages: [
      { role: "user", content: "Nhập 8 triệu bánh kẹo Tết được không?" },
      { role: "assistant", content: first.answer },
      { role: "user", content: "Thu của khách 70 triệu được không?" },
      { role: "user", content: "Nếu tôi vẫn muốn nhập hàng thì sao" },
    ],
  });
  expect(next.askBuy?.requestedAmount).toBe(8000000);
  expect(next.offers).toMatchObject([{ id: "paylater", amount: 5000000 }]);
  expect(next.answer).toContain("Ví Trả Sau của MoMo");
  const none = await m.chat(q("Nếu tôi vẫn muốn nhập hàng thì sao"));
  expect(none.askBuy?.requestedAmount).toBeNull();
  expect(none.offers).toEqual([]);
});
