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
