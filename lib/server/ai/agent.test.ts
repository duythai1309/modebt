import { it, expect, vi } from "vitest";
import type { Ai } from "./client";
import type { ShopContext } from "../store";
import { runAgent } from "./agent";
import type { AgentRequest } from "@/lib/contracts";
vi.mock("./agent-tools", async (original) => ({
  ...(await original<typeof import("./agent-tools")>()),
  loadAgentLedger: async () => ({
    now: "2026-12-02T03:00:00Z",
    viewer: false,
    parties: [],
    cash: { bank: 100, cash: 300 },
  }),
}));
const req: AgentRequest = {
  source: "voice",
  messages: [{ role: "user", text: "Tiền đang có bao nhiêu?" }],
};
const ctx = { role: "editor" } as ShopContext;
it("returns ledger-derived data without a key", async () => {
  expect(await runAgent(req, ctx, null)).toMatchObject({
    usedAi: false,
    actions: [],
    cards: [{ rows: [{ amount: 300 }, { amount: 100 }] }],
  });
});
it("caps the tool loop at four model calls and ignores unverified model text", async () => {
  const names = [
    "get_cash",
    "get_weekly",
    "get_reports",
    "list_due",
    "create_party",
  ];
  const create = vi.fn(async () => ({
    choices: [
      {
        message: {
          role: "assistant",
          content: "500 tỷ",
          tool_calls: [
            {
              id: "call",
              type: "function",
              function: { name: names.shift(), arguments: "{}" },
            },
          ],
        },
      },
    ],
  }));
  const ai = {
    client: { chat: { completions: { create } } },
    model: "fake",
  } as unknown as Ai;
  const response = await runAgent(req, ctx, ai);
  expect(create).toHaveBeenCalledTimes(4);
  expect(response.usedAi).toBe(true);
  expect(response.cards.length).toBe(4);
  expect(JSON.stringify(response)).not.toContain("500 tỷ");
  expect(response.actions).toEqual([]);
});

it("proposes a credit for a new named customer through the backend fallback", async () => {
  const response = await runAgent(
    {
      source: "voice",
      messages: [
        { role: "user", text: "Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả" },
      ],
    },
    ctx,
    null,
  );
  expect(response.actions[0]).toMatchObject({
    kind: "entry",
    title: "Ghi Anh Tuấn mua chịu 50.000đ",
    entry: {
      partyId: null,
      partyName: "Anh Tuấn",
      amount: 50000,
      kind: "credit",
      dueDate: "2026-12-04",
    },
  });
});

it("still proposes an unknown customer after the model only searches for a name", async () => {
  const create = vi.fn(async () => ({
    choices: [
      {
        message: {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "find",
              type: "function",
              function: {
                name: "find_party",
                arguments: JSON.stringify({ partyName: "Anh Tuấn" }),
              },
            },
          ],
        },
      },
    ],
  }));
  const ai = {
    client: { chat: { completions: { create } } },
    model: "fake",
  } as unknown as Ai;
  const response = await runAgent(
    {
      source: "text",
      messages: [
        { role: "user", text: "Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả" },
      ],
    },
    ctx,
    ai,
  );
  expect(response.actions[0]).toMatchObject({
    entry: {
      partyId: null,
      partyName: "Anh Tuấn",
      kind: "credit",
      amount: 50000,
    },
  });
});
