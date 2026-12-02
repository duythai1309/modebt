import { it, expect, vi } from "vitest";
import type { Ai } from "./client";
import type { ShopContext } from "../store";
import { runAgent } from "./agent";
import type { AgentRequest } from "@/lib/contracts";
const ledgerParties = vi.hoisted(() => [] as unknown[]);
vi.mock("./agent-tools", async (original) => ({
  ...(await original<typeof import("./agent-tools")>()),
  loadAgentLedger: async () => ({
    now: "2026-12-02T03:00:00Z",
    viewer: false,
    parties: ledgerParties,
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
  // gpt-6-luna returns HTTP 400 for function tools unless reasoning is off.
  for (const [params] of create.mock.calls as unknown as [{ reasoning_effort?: string }][])
    expect(params.reasoning_effort).toBe("none");
  expect(response.usedAi).toBe(true);
  expect(response.cards.length).toBe(4);
  expect(JSON.stringify(response)).not.toContain("500 tỷ");
  expect(response.actions).toEqual([]);
});

it("proposes a credit for a new named customer through the backend fallback", async () => {
  const response = await runAgent({ source: "voice", messages: [{role: "user",text: "Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả"}]},ctx,null);
  expect(response.actions[0]).toMatchObject({kind:"entry",title:"Ghi Anh Tuấn mua chịu 50.000đ",entry:{partyId:null,partyName:"Anh Tuấn",amount:50000,kind:"credit",dueDate:"2026-12-04"}});
});

it("still proposes an unknown customer after the model only searches for a name", async () => {
  const create=vi.fn(async()=>({choices:[{message:{role:"assistant",content:null,tool_calls:[{id:"find",type:"function",function:{name:"find_party",arguments:JSON.stringify({partyName:"Anh Tuấn"})}}]}}]}));
  const ai={client:{chat:{completions:{create}}},model:"fake"} as unknown as Ai;
  const response=await runAgent({source:"text",messages:[{role:"user",text:"Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả"}]},ctx,ai);
  expect(response.actions[0]).toMatchObject({entry:{partyId:null,partyName:"Anh Tuấn",kind:"credit",amount:50000}});
});

it("a compound turn with one unclear amount proposes the clear part and asks about the rest", async () => {
  ledgerParties.push({ id: "00000000-0000-4000-8000-000000000001", name: "Cô Lan", role: "customer", balance: 0, phone: null });
  try {
    const r = await runAgent(
      { source: "voice", messages: [{ role: "user", text: "Cô Lan trả vài chục nghìn, rồi Cô Lan mua chịu hai chục nghìn." }] },
      ctx,
      null,
    );
    expect(r.actions).toHaveLength(1);
    expect(r.reply).toMatch(/^Mình chuẩn bị sẵn: Cô Lan mua chịu 20\.000đ\. .*Phần “Cô Lan trả …” mình chưa ghi: bạn cho biết số tiền/);
  } finally {
    ledgerParties.length = 0;
  }
});

it("strips markdown the model adds: the apps render replies as plain text (screenshot 02/12)", async () => {
  const { plainText } = await import("./persona");
  expect(plainText("Ngày mai, bạn nên ưu tiên liên hệ **Quán cà phê Góc Phố** và **Tiệm sửa xe 24h** trước.")).toBe(
    "Ngày mai, bạn nên ưu tiên liên hệ Quán cà phê Góc Phố và Tiệm sửa xe 24h trước.",
  );
  expect(plainText("## Gợi ý\n`Cô Lan` và __Chị Hoa__")).toBe("Gợi ý\nCô Lan và Chị Hoa");
  const replies = [
    { tool_calls: [{ id: "c", type: "function", function: { name: "list_due", arguments: "{}" } }] },
    { content: "Bạn nên ưu tiên liên hệ **Quán cà phê Góc Phố** trước." },
  ];
  const create = vi.fn(async () => ({ choices: [{ message: { role: "assistant", content: null, ...replies.shift() } }] }));
  const r = await runAgent(
    { source: "text", messages: [{ role: "user", text: "Ngày mai nên ưu tiên liên hệ ai trước?" }] },
    ctx,
    { client: { chat: { completions: { create } } }, model: "fake" } as unknown as Ai,
  );
  expect(r.reply).not.toContain("**");
});

it("logs why the model path fell back (status only, no user text) instead of failing silently", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const create = vi.fn(async () => {
    throw Object.assign(new Error("Function tools with reasoning_effort are not supported"), { status: 400 });
  });
  const r = await runAgent(
    { source: "text", messages: [{ role: "user", text: "Ngày mai nên ưu tiên liên hệ ai trước?" }] },
    ctx,
    { client: { chat: { completions: { create } } }, model: "fake" } as unknown as Ai,
  );
  expect(r.usedAi).toBe(false);
  expect(warn).toHaveBeenCalledWith("[ai-fallback]", "agent", 400, expect.anything(), expect.stringContaining("reasoning_effort"));
  expect(JSON.stringify(warn.mock.calls)).not.toContain("ưu tiên");
  warn.mockRestore();
});
