// Round 15: complete spoken entries skip the model; anything incomplete still uses it.
import { expect, it, vi } from "vitest";
import type { Ai } from "./client";
import type { ShopContext } from "../store";
import { runAgent } from "./agent";
const fixture = vi.hoisted(() => ({
  now: "2026-12-02T03:00:00Z",
  viewer: false,
  parties: [
    {
      id: "10000000-0000-4000-8000-000000000001",
      name: "Cô Lan",
      role: "customer" as const,
      balance: 70000,
      phone: null,
      note: null,
      createdAt: "2026-01-01T00:00:00Z",
      nextDue: null,
      oldestUnpaidAt: null,
      lastPaymentAt: null,
      risk: { score: 0, level: "low" as const, reasons: [], explanation: "" },
    },
  ],
  cash: { cash: 300000, bank: 100000 },
}));
vi.mock("./agent-tools", async (original) => ({
  ...(await original<typeof import("./agent-tools")>()),
  loadAgentLedger: async () => fixture,
}));
const ctx = { role: "editor" } as ShopContext;
const model = () => {
  const create = vi.fn(async () => ({
    choices: [{ message: { role: "assistant", content: "Ừ", tool_calls: [] } }],
  }));
  return {
    create,
    ai: {
      client: { chat: { completions: { create } } },
      model: "fake",
    } as unknown as Ai,
  };
};
it("hit: voice entry with a known party, amount and kind needs no model call", async () => {
  const { ai, create } = model();
  const r = await runAgent(
    {
      source: "voice",
      messages: [{ role: "user", text: "Cô Lan mua chịu năm mươi nghìn" }],
    },
    ctx,
    ai,
  );
  expect(create).not.toHaveBeenCalled();
  expect(r.usedAi).toBe(false);
  expect(r).toMatchObject({ modelCalls: 0 });
  expect(r.actions).toHaveLength(1);
  expect(r.actions[0].entry).toMatchObject({
    partyId: fixture.parties[0].id,
    amount: 50000,
    kind: "credit",
  });
});
it("miss: unknown party (would need create/choose) still goes to the model", async () => {
  const { ai, create } = model();
  await runAgent(
    {
      source: "voice",
      messages: [{ role: "user", text: "Anh Tuấn mua chịu 50 nghìn" }],
    },
    ctx,
    ai,
  );
  expect(create).toHaveBeenCalled();
});
it("miss: missing amount still goes to the model", async () => {
  const { ai, create } = model();
  await runAgent(
    { source: "voice", messages: [{ role: "user", text: "Cô Lan mua chịu" }] },
    ctx,
    ai,
  );
  expect(create).toHaveBeenCalled();
});
it("typed text keeps the model path even when complete", async () => {
  const { ai, create } = model();
  await runAgent(
    {
      source: "text",
      messages: [{ role: "user", text: "Cô Lan mua chịu 50 nghìn" }],
    },
    ctx,
    ai,
  );
  expect(create).toHaveBeenCalled();
});
