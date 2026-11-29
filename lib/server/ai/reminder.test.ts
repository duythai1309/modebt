import { expect, it, vi } from "vitest";
import { checkNumbers, templateReminder, writeReminder } from "./reminder";
import type { Ai } from "./client";
const facts = {
  name: "Chị Lan",
  shopName: "Tiệm Ba",
  balance: 85000,
  oldestDate: "10/11",
  daysOverdue: 18,
  lastPaymentDate: null,
  promiseDate: null,
  url: "https://example.com/s/123abc123abc123abc123abc",
};
it("accepts templates and rejects invented money/date values", () => {
  for (const tone of ["gentle", "clear", "firm"] as const)
    expect(checkNumbers(templateReminder(tone, facts), facts)).toBe(true);
  expect(checkNumbers(`Bạn nợ 99.000đ ${facts.url}`, facts)).toBe(false);
  expect(checkNumbers(`Bạn nợ 85k ${facts.url}`, facts)).toBe(true);
  expect(checkNumbers("Nợ 85k", facts)).toBe(false);
});
it("falls back when fake AI changes the amount or fails", async () => {
  const ai = {
    client: {
      responses: {
        create: vi
          .fn()
          .mockResolvedValue({ output_text: `Nợ 100.000đ ${facts.url}` }),
      },
    },
    model: "fake",
  } as unknown as Ai;
  expect(await writeReminder("gentle", facts, ai)).toEqual({
    message: templateReminder("gentle", facts),
    usedAi: false,
  });
  expect((await writeReminder("clear", facts, null)).usedAi).toBe(false);
});
it("strips markdown so SMS/Zalo show plain text", async () => {
  const ai = {
    client: {
      responses: {
        create: vi.fn().mockResolvedValue({
          output_text: `Chào Chị Lan, còn **85.000đ** chưa thanh toán. __Xem__: ${facts.url}`,
        }),
      },
    },
    model: "fake",
  } as unknown as Ai;
  expect(await writeReminder("gentle", facts, ai)).toEqual({
    message: `Chào Chị Lan, còn 85.000đ chưa thanh toán. Xem: ${facts.url}`,
    usedAi: true,
  });
});
