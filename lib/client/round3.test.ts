import { expect, it, vi } from "vitest";
it("mock incoming produces a new list after simulation and supports confirmation", async () => {
  vi.stubEnv("NEXT_PUBLIC_MOCK", "1");
  const { mock } = await import("./mock");
  const { round3 } = await import("./round3");
  await mock.seedDemo();
  const before = await round3.incoming();
  const payment = await round3.simulate();
  const after = await round3.incoming();
  expect(after).not.toBe(before);
  expect(after).toHaveLength(before.length + 1);
  const customer = (await mock.listCustomers()).find(
    (c) => c.name === "Quán cà phê Góc Phố",
  )!;
  const result = await round3.confirm(payment.id, customer.id);
  expect(result.entry?.kind).toBe("payment");
  expect(result.incoming.status).toBe("matched");
  vi.unstubAllEnvs();
});

it("sends at most 20 recent chat messages to the API", async () => {
  vi.stubEnv("NEXT_PUBLIC_MOCK", "0");
  const fetch = vi
    .fn()
    .mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: "Mình đang xem sổ",
        links: [],
        suggestions: [],
        askBuy: null,
        usedAi: false,
      }),
    });
  vi.stubGlobal("fetch", fetch);
  const { round3 } = await import("./round3");
  await round3.chat(
    Array.from({ length: 25 }, (_, i) => ({
      role: "user",
      content: String(i),
    })),
  );
  const body = JSON.parse(fetch.mock.calls[0][1].body);
  expect(body.messages).toHaveLength(20);
  expect(body.messages[0].content).toBe("5");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
