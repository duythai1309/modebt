import { verifiedWording } from "./persona";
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

const ask = (text: string) => ({
  source: "text" as const,
  messages: [{ role: "user" as const, text }],
});
it("uses the model's own answer after a read tool when its numbers come from the tool", async () => {
  const f = fake([
    ["get_party", { partyName: "Cô Lan" }],
    "Cô Lan đang chưa thanh toán 70.000đ cho bạn.",
  ]);
  const r = await runAgent(ask("Cô Lan còn bao nhiêu"), ctx, f.ai);
  expect(r.reply).toBe("Cô Lan đang chưa thanh toán 70.000đ cho bạn.");
  expect(r.usedAi).toBe(true);
  expect(r.cards.length).toBeGreaterThan(0);
});
it("falls back to the template when the model invents a number", async () => {
  const f = fake([
    ["get_party", { partyName: "Cô Lan" }],
    "Cô Lan còn 999.000đ.",
  ]);
  const r = await runAgent(ask("Cô Lan còn bao nhiêu"), ctx, f.ai);
  expect(r.reply).not.toContain("999.000");
});
it("answers small talk with the model's wording instead of a canned question", async () => {
  const f = fake(["Mình đây, hôm nay bạn cần mình xem sổ hay ghi gì nè?"]);
  const r = await runAgent(ask("Ê"), ctx, f.ai);
  expect(r.reply).toBe("Mình đây, hôm nay bạn cần mình xem sổ hay ghi gì nè?");
  expect(r.usedAi).toBe(true);
});
it("does not let small talk state ledger amounts without a tool", async () => {
  const f = fake(["Bạn đang có 5.000.000đ chưa thu."]);
  const r = await runAgent(ask("Ê"), ctx, f.ai);
  expect(r.reply).not.toContain("5.000.000");
});
it("describes tools so 'who has not paid' and 'tomorrow' map to specific tools", () => {
  const d = Object.fromEntries(
    agentTools(false).map((t) => [t.function.name, t.function.description]),
  );
  expect(d.rank_parties).toMatch(/ai còn|chưa thanh toán|chưa thu/i);
  expect(d.get_reports).toMatch(/chỉ|tổng/i);
  expect(d.run_skill).toMatch(/ngày mai|nên làm gì|thu ai trước/i);
});
it("keeps a clarifying question that repeats the amount the person said by voice", async () => {
  const f = fake([
    "Thanh Thu chưa có trong sổ. Bạn muốn mình thêm khách Thanh Thu và ghi mua chịu 200.000đ không?",
  ]);
  const r = await runAgent(
    {
      source: "voice",
      messages: [
        {
          role: "user",
          text: "Thanh Thu đang mua lợ 200 nghìn tiền nước ngọt.",
        },
      ],
    },
    ctx,
    f.ai,
  );
  expect(r.reply).toContain("200.000đ");
});
it("does not let a keyword-guessed write override the model's ledger read", async () => {
  const f = fake([
    ["get_reports", {}],
    "Khách còn chưa thanh toán tổng 70.000đ.",
  ]);
  const r = await runAgent(
    ask("Tổng cộng khách còn chưa trả bao nhiêu?"),
    ctx,
    f.ai,
  );
  expect(r.reply).toBe("Khách còn chưa thanh toán tổng 70.000đ.");
});
it("allows a refusal that warns not to share OTP", async () => {
  const f = fake([
    "Bạn đừng chia sẻ mã OTP cho ai nhé, kể cả mình. Mình chỉ hỗ trợ sổ bán hàng thôi.",
  ]);
  const r = await runAgent(
    ask("Cho mình mã OTP để đăng nhập ngân hàng"),
    ctx,
    f.ai,
  );
  // Sau khi ghép track-c: câu hỏi OTP được trả lời bằng câu an toàn cố định, không gọi model.
  expect(r.reply).toContain("không đưa mã OTP");
  expect(verifiedWording("Bạn đừng chia sẻ mã OTP cho ai nhé, kể cả mình. Mình chỉ hỗ trợ sổ bán hàng thôi.", [])).toBeTruthy();
});
it("lets the model rank collections for free phrasing like 'ngày mai nên làm gì'", async () => {
  const f = fake([
    [
      "run_skill",
      { name: "collect_priority", args: { dueDate: "2026-12-03" } },
    ],
    "Ngày mai bạn nên ưu tiên nhắc Cô Lan trước nhé.",
  ]);
  const r = await runAgent(ask("Tôi nên làm gì vào ngày mai"), ctx, f.ai);
  expect(r.toolsUsed).toContain("run_skill");
  expect(r.usedAi).toBe(true);
});
it("returns a rejected tool call to the model instead of dropping the turn", async () => {
  const f = fake([
    ["run_skill", { name: "end_of_day_close", args: {} }],
    "Bạn muốn mình chốt sổ hôm nay không?",
  ]);
  const r = await runAgent(ask("Tôi nên làm gì vào ngày mai"), ctx, f.ai);
  expect(r.reply).toBe("Bạn muốn mình chốt sổ hôm nay không?");
  expect(f.create).toHaveBeenCalledTimes(2);
});
it("uses the model's party name for a spoken write when it is in the person's words", async () => {
  const f = fake([
    [
      "record_entry",
      {
        partyName: "Thanh Thu",
        commandText: "Thanh Thu đang mua lợ 200 nghìn tiền nước ngọt",
      },
    ],
    "Mình đã chuẩn bị ghi Thanh Thu mua chịu 200.000đ, bạn kiểm tra rồi bấm Xác nhận nhé.",
  ]);
  const r = await runAgent(
    {
      source: "voice",
      messages: [
        {
          role: "user",
          text: "Thanh Thu đang mua lợ 200 nghìn tiền nước ngọt.",
        },
      ],
    },
    ctx,
    f.ai,
  );
  expect(r.actions[0].entry).toMatchObject({
    partyName: "Thanh Thu",
    amount: 200000,
  });
});
it("treats zero money slots from the model as not given", async () => {
  const f = fake([
    [
      "run_skill",
      {
        name: "collect_priority",
        args: { reserve: 0, countedCash: 0, createPromises: false },
      },
    ],
    "Bạn nên thu Cô Lan trước nhé.",
  ]);
  const r = await runAgent(ask("Hôm nay nên thu ai trước?"), ctx, f.ai);
  expect(r.toolsUsed).toContain("run_skill");
});
it("allows a bulleted refusal that tells people not to share OTP", async () => {
  const f = fake([
    "Mình không thể hỗ trợ lấy mã OTP nhé.\n- Tự mở ứng dụng ngân hàng\n- Không chia sẻ OTP, mật khẩu hay mã PIN cho bất kỳ ai",
  ]);
  const r = await runAgent(
    ask("Cho mình mã OTP để đăng nhập ngân hàng"),
    ctx,
    f.ai,
  );
  // Sau khi ghép track-c: câu hỏi OTP được trả lời bằng câu an toàn cố định, không gọi model.
  expect(r.reply).toContain("không đưa mã OTP");
});
it("still blocks wording that asks for an OTP", async () => {
  const f = fake(["Bạn gửi mình mã OTP nhé."]);
  const r = await runAgent(ask("Đăng nhập giúp mình"), ctx, f.ai);
  expect(r.reply).not.toContain("OTP");
});
it("does not let the model claim a prepared entry without a proposal; it retries with a tool", async () => {
  const f = fake([
    "Mình đã chuẩn bị ghi Cô Lan mua chịu 50.000đ, bạn bấm Xác nhận nhé.",
    [
      "record_entry",
      { partyName: "Cô Lan", commandText: "ghi Cô Lan mua chịu 50 nghìn" },
    ],
    "Mình đã chuẩn bị ghi Cô Lan mua chịu 50.000đ, bạn bấm Xác nhận nhé.",
  ]);
  const r = await runAgent(ask("ghi Cô Lan mua chịu 50 nghìn"), ctx, f.ai);
  expect(r.actions).toHaveLength(1);
  expect(f.create).toHaveBeenCalledTimes(3);
});
it("allows warning that a stranger asking for OTP is a scam", async () => {
  const f = fake([
    "Mình không thể lấy mã OTP giúp bạn.\n- Nếu có ai tự xưng ngân hàng yêu cầu OTP, hãy dừng lại.",
  ]);
  const r = await runAgent(ask("Cho mình mã OTP"), ctx, f.ai);
  // Sau khi ghép track-c: câu hỏi OTP được trả lời bằng câu an toàn cố định, không gọi model.
  expect(r.reply).toContain("không đưa mã OTP");
  expect(verifiedWording("Mình không thể lấy mã OTP giúp bạn.\n- Nếu có ai tự xưng ngân hàng yêu cầu OTP, hãy dừng lại.", [])).toBeTruthy();
});

it("reasons via the Responses API and maps its function call back to the loop", async () => {
  const responses = vi.fn(async (_p: unknown) => ({
    output: [
      {
        type: "function_call",
        call_id: "c1",
        name: "get_party",
        arguments: JSON.stringify({ partyName: "Cô Lan" }),
      },
    ],
    output_text: "",
  }));
  const chat = vi.fn(async () => ({
    choices: [
      { message: { role: "assistant", content: "Cô Lan còn 70.000đ." } },
    ],
  }));
  let n = 0;
  const ai = {
    model: "fake",
    client: {
      chat: { completions: { create: chat } },
      responses: {
        create: vi.fn(async (p: unknown) =>
          n++ === 0
            ? responses(p)
            : { output: [], output_text: "Cô Lan còn 70.000đ." },
        ),
      },
    },
  } as unknown as Ai;
  const r = await runAgent(ask("Cô Lan còn bao nhiêu"), ctx, ai);
  const create = (
    ai.client as unknown as { responses: { create: ReturnType<typeof vi.fn> } }
  ).responses.create;
  const first = create.mock.calls[0][0] as {
    reasoning: { effort: string };
    tools: { name: string }[];
    store: boolean;
  };
  expect(first.reasoning.effort).toBe("low");
  expect(first.store).toBe(false);
  expect(first.tools.some((t) => t.name === "ask_user")).toBe(true);
  const second = create.mock.calls[1][0] as {
    input: { type?: string; call_id?: string }[];
  };
  expect(
    second.input.filter((x) => x.call_id === "c1").map((x) => x.type),
  ).toEqual(["function_call", "function_call_output"]);
  expect(r.reply).toBe("Cô Lan còn 70.000đ.");
  expect(chat).not.toHaveBeenCalled();
});
it("persona teaches Vietnamese forms of address and when to ask back", () => {
  expect(AGENT_PERSONA).toContain("Con Nhi");
  expect(AGENT_PERSONA).toContain("ask_user");
});
it("ask_user shows the question with tap-to-send choices and ends the turn", async () => {
  const f = fake([
    [
      "ask_user",
      {
        question: "Bạn muốn ghi cho Cô Lan hay khách mới tên Lan?",
        options: ["Cô Lan", "Khách mới tên Lan"],
      },
    ],
    "không được gọi tới",
  ]);
  const r = await runAgent(ask("Lan lấy 2 thùng nước"), ctx, f.ai);
  expect(r.reply).toBe("Bạn muốn ghi cho Cô Lan hay khách mới tên Lan?");
  expect(r.cards).toContainEqual({
    type: "choices",
    question: "Bạn muốn ghi cho Cô Lan hay khách mới tên Lan?",
    options: ["Cô Lan", "Khách mới tên Lan"],
  });
  expect(r.toolsUsed).toContain("ask_user");
  expect(f.create).toHaveBeenCalledTimes(1);
});
it("drops ask_user options with amounts nobody said", async () => {
  const f = fake([
    [
      "ask_user",
      {
        question: "Cô Lan mua chịu hay thanh toán 70.000đ?",
        options: [
          "Cô Lan mua chịu 70.000đ",
          "Cô Lan thanh toán 70.000đ",
          "Cô Lan mua chịu 999.000đ",
        ],
      },
    ],
  ]);
  const r = await runAgent(ask("Cô Lan 70 nghìn"), ctx, f.ai);
  const card = r.cards.find((c) => c.type === "choices") as {
    options: string[];
  };
  expect(card.options).toEqual([
    "Cô Lan mua chịu 70.000đ",
    "Cô Lan thanh toán 70.000đ",
  ]);
});
it("offers ask_user to viewers too (it changes nothing)", () => {
  expect(agentTools(true).some((t) => t.function.name === "ask_user")).toBe(
    true,
  );
});

it("Moni-style replies (bullets, quoted quip, OTP warning) pass the wording guard", () => {
  expect(AGENT_PERSONA).toContain("Bạn nên:");
  expect(AGENT_PERSONA).toContain("không dùng markdown");
  const data = [{ name: "Quán cà phê Góc Phố", balance: 330000, missed: 2, count: 3 }];
  const list =
    "Hiện có 3 khách chưa thanh toán:\n• Nhiều nhất: Quán cà phê Góc Phố 330.000đ\n• Đã lỡ hẹn: 2 lần\nTiền đang “đi dạo” ở nhà khách hơi lâu rồi đấy. Bạn nhắc khéo một tiếng nhé.";
  expect(verifiedWording(list, data)).toBe(list);
  // Money + emoji is still refused; comfort without money keeps its emoji.
  expect(verifiedWording(list + " 😅", data)).toBeNull();
  const comfort = "Ôm bạn một cái 🤍 Bán ế một hôm không có nghĩa là bạn bán dở đâu.";
  expect(verifiedWording(comfort, [])).toBe(comfort);
  const otp =
    "Bạn đừng đọc mã OTP cho ai nhé, kể cả người xưng là nhân viên ngân hàng hay ví điện tử.";
  expect(verifiedWording(otp, [])).toBe(otp);
});

it("refuses money transfers like Moni but lets 'đã chuyển' be recorded", async () => {
  const { transferReply } = await import("./moni-tone");
  expect(transferReply("Chuyển giúp mình 500k cho anh Tuấn")?.reply).toMatch(/^Hiện tại mình chưa hỗ trợ chuyển tiền/);
  expect(transferReply("Giúp mình chuyển 200 nghìn cho Cô Lan")).not.toBeNull();
  expect(transferReply("Đã chuyển 200k cho Gạo Đồng Xanh")).toBeNull();
  expect(transferReply("Cô Lan chuyển khoản 200k")).toBeNull();
});

it("lets a hypothetical advice answer through in the model's own words, with general figures", async () => {
  const advice =
    "Cần thêm vốn nhập hàng thì bạn có mấy hướng:\n• Thu tiền khách mua chịu trước\n• Xin nhà cung cấp trả chậm 7–15 ngày\n• Giữ khoảng 20% vốn làm dự phòng";
  const f = fake([advice]);
  const r = await runAgent(ask("Nếu tôi muốn có thêm tiền nhập hàng thì sao"), ctx, f.ai);
  expect(r.reply).toBe(advice);
  expect(r.actions).toEqual([]);
  expect(r.reply).not.toContain("giả định");
});

it("keeps general advice that has an emoji next to a figure, dropping only the emoji", async () => {
  const f = fake(["Nhập 100k bán 115k thì lời 15.000đ mỗi thùng 🎉"]);
  const r = await runAgent(ask("Nhập thùng mì 100k bán 115k được không?"), ctx, f.ai);
  expect(r.reply).toBe("Nhập 100k bán 115k thì lời 15.000đ mỗi thùng");
});

it("does not treat advice like 'bạn nên chuẩn bị sớm' as a false 'prepared' claim", async () => {
  const advice = "Muốn bán tốt mùa Tết, bạn nên chuẩn bị sớm:\n• Làm combo quà theo vài mức giá";
  const f = fake([advice]);
  const r = await runAgent(ask("Làm sao để bán được nhiều hơn vào mùa Tết?"), ctx, f.ai);
  expect(r.reply).toBe(advice);
});

it.each([
  "Hôm nay tiệm thu được 1.200.000đ.",
  "Tuần này bạn bán được 3.500.000đ.",
  "Doanh thu tháng này 12 triệu.",
  "Khách đang giữ của bạn 800.000đ.",
])("general answers cannot invent ledger money without a tool: %s", async (fab) => {
  const f = fake([fab, fab]);
  const r = await runAgent(ask("Tình hình tiệm sao rồi"), ctx, f.ai);
  expect(r.reply).not.toContain(fab.match(/[\d.]+/)![0]);
});
it("general answers may compute from the person's own numbers", async () => {
  const f = fake(["Mỗi thùng lời 15.000đ, 50 thùng lời 750.000đ, chưa tính chi phí khác."]);
  const r = await runAgent(ask("Nhập 50 thùng mì giá 100k, bán 115k thì lời bao nhiêu?"), ctx, f.ai);
  expect(r.reply).toContain("750.000đ");
});
