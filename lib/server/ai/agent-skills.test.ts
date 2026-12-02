import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import type { Ai } from "./client";
import type { ShopContext } from "../store";
import { runAgent } from "./agent";
import { executeAgentTool, agentTools } from "./agent-tools";
import { AGENT_PERSONA } from "./persona";
import { skillTools, loadSkill } from "./skills";
const fixture = vi.hoisted(() => ({
  now: "2026-12-02T03:00:00Z",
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
  entries: [],
  cash: { cash: 300000, bank: 100000 },
}));
vi.mock("./agent-tools", async (original) => ({
  ...(await original<typeof import("./agent-tools")>()),
  loadAgentLedger: async () => fixture,
}));
const ctx = { role: "owner" } as ShopContext;
const req = {
  source: "text" as const,
  messages: [{ role: "user" as const, text: "Đối chiếu với Cô Lan" }],
};
function fake(calls: ([string, object] | string)[]) {
  const create = vi.fn(async (input: unknown) => {
    void input;
    const next = calls.shift();
    return {
      choices: [
        {
          message:
            typeof next === "string"
              ? { role: "assistant", content: next }
              : {
                  role: "assistant",
                  content: null,
                  tool_calls: next
                    ? [
                        {
                          id: String(create.mock.calls.length),
                          type: "function",
                          function: {
                            name: next[0],
                            arguments: JSON.stringify(next[1]),
                          },
                        },
                      ]
                    : [],
                },
        },
      ],
    };
  });
  return {
    create,
    ai: {
      client: { chat: { completions: { create } } },
      model: "fake",
    } as unknown as Ai,
  };
}
it("loads a bundled prompt, follows allowed tools and accepts only source-backed wording", async () => {
  const f = fake([
    ["load_skill", { name: "reconcile_party" }],
    ["get_party", { partyName: "Cô Lan" }],
    ["search_entries", { partyName: "Cô Lan" }],
    "Cô Lan còn chưa thanh toán 70.000đ.",
  ]);
  const r = await runAgent(req, ctx, f.ai);
  expect(r.reply).toContain("70.000đ");
  expect(r.usedAi).toBe(true);
  expect(r.suggestions).toEqual([]);
  const invocation = f.create.mock.calls.at(-1)![0] as unknown as {
    messages: unknown[];
    tools: { function: { name: string } }[];
  };
  expect(JSON.stringify(invocation.messages)).toContain(
    "Giải thích từng khoản",
  );
  expect(
    invocation.tools.every((t) =>
      skillTools("reconcile_party").includes(t.function.name),
    ),
  ).toBe(true);
});
it("rejects hallucinated numbers, premature success and forbidden skill tools", async () => {
  for (const text of ["Bạn còn 500 tỷ.", "Đã ghi 70.000đ."]) {
    const f = fake([
      ["load_skill", { name: "reconcile_party" }],
      ["get_party", { partyName: "Cô Lan" }],
      text,
    ]);
    expect((await runAgent(req, ctx, f.ai)).reply).not.toBe(text);
  }
  const f = fake([
    ["load_skill", { name: "business_advice" }],
    ["create_party", { commandText: "thêm khách X" }],
  ]);
  expect((await runAgent(req, ctx, f.ai)).actions).toEqual([]);
});
it("caps prompt skill at six model turns and rejects ungrounded plan amounts", async () => {
  const f = fake([
    ["load_skill", { name: "reconcile_party" }],
    ...Array.from(
      { length: 8 },
      (_, i) => ["search_entries", { limit: i + 1 }] as [string, object],
    ),
  ]);
  await runAgent(req, ctx, f.ai);
  expect(f.create).toHaveBeenCalledTimes(6);
  await expect(
    executeAgentTool(
      "run_skill",
      { name: "supplier_payment_plan", args: { reserve: 50000 } },
      req,
      ctx,
      fixture,
    ),
  ).rejects.toThrow();
  await expect(
    executeAgentTool(
      "propose_plan",
      {
        title: "X",
        items: Array(11).fill({
          tool: "update_cash",
          params: { cash: 1, bank: 2 },
        }),
      },
      req,
      ctx,
      fixture,
    ),
  ).rejects.toThrow();
});
it("excludes propose_plan for viewers and bundles all three prompt skills", () => {
  expect(agentTools(true).some((t) => t.function.name === "propose_plan")).toBe(
    false,
  );
  for (const name of [
    "reconcile_party",
    "business_advice",
    "ledger_cleanup",
  ] as const) {
    expect(loadSkill(name)).toContain(`name: ${name}`);
    expect(loadSkill(name)).toBe(
      readFileSync(new URL(`./skills/${name}.md`, import.meta.url), "utf8"),
    );
    expect(skillTools(name).length).toBeGreaterThan(1);
  }
  expect(AGENT_PERSONA).toContain('Xưng "mình", gọi người dùng là "bạn"');
});

it("builds a validated plan from the user's own command without executing a write", async () => {
  const text = "Ghi Cô Lan mua chịu 50k";
  const r = await executeAgentTool(
    "propose_plan",
    {
      title: "Kế hoạch ghi sổ",
      items: [{ tool: "record_entry", commandText: text }],
    },
    { source: "text", messages: [{ role: "user", text }] },
    ctx,
    fixture,
  );
  expect(r.actions).toEqual([]);
  expect(r.cards[0]).toMatchObject({
    type: "plan",
    plan: {
      items: [{ entry: { amount: 50000, partyId: fixture.parties[0].id } }],
    },
  });
  await expect(
    executeAgentTool(
      "propose_plan",
      {
        title: "X",
        items: [
          { tool: "record_entry", commandText: text },
          { tool: "record_entry", commandText: text },
        ],
      },
      { source: "text", messages: [{ role: "user", text }] },
      ctx,
      fixture,
    ),
  ).rejects.toThrow("lặp");
  await expect(
    executeAgentTool(
      "propose_plan",
      {
        title: "X",
        items: [
          {
            tool: "record_entry",
            params: {
              partyId: fixture.parties[0].id,
              kind: "credit",
              amount: 99000,
            },
          },
        ],
      },
      { source: "text", messages: [{ role: "user", text }] },
      ctx,
      fixture,
    ),
  ).rejects.toThrow();
});
it("persona guards financial wording, permits approved labels and refuses model arithmetic", async () => {
  const { verifiedWording } = await import("./persona");
  expect(verifiedWording("Anh/chị còn 70.000đ.", [{ balance: 70000 }])).toBe(
    "Bạn còn 70.000đ.",
  );
  for (const text of [
    "Đã ghi 70.000đ.",
    "Bạn còn nợ 70.000đ.",
    "Bạn gửi OTP nhé.",
    "Còn 100.000đ.",
    "70.000đ 😊",
  ])
    expect(verifiedWording(text, [{ a: 70000, b: 30000 }])).toBeNull();
  expect(verifiedWording("Nợ quá hạn 70.000đ.", [{ a: 70000 }])).not.toBeNull();
});
