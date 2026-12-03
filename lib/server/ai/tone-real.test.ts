/**
 * Real-model tone check (Moni style). Skipped unless REAL_TONE=1 with OPENAI_API_KEY/OPENAI_MODEL set.
 * Ledger is an in-memory fixture (no Supabase); hard stop on an estimated budget.
 */
import { writeFileSync } from "node:fs";
import { it, vi } from "vitest";
import type { ShopContext } from "../store";
import { runAgent } from "./agent";
import { getAi } from "./client";

const party = (
  id: string,
  name: string,
  role: "customer" | "supplier",
  balance: number,
  nextDue: string | null,
  oldestUnpaidAt: string | null,
  level: "low" | "medium" | "high" = "low",
) => ({
  id,
  name,
  role,
  balance,
  phone: null,
  note: null,
  createdAt: "2026-10-01T00:00:00Z",
  nextDue,
  oldestUnpaidAt,
  lastPaymentAt: null,
  risk: { score: level === "high" ? 80 : 10, level, reasons: [], explanation: "" },
});
const fixture = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("./agent-tools", async (original) => ({
  ...(await original<typeof import("./agent-tools")>()),
  loadAgentLedger: async () => fixture.value,
}));
fixture.value = {
  now: "2026-12-03T03:00:00Z",
  parties: [
    party("10000000-0000-4000-8000-000000000001", "Cô Lan", "customer", 330000, "2026-11-20", "2026-11-10T00:00:00Z", "high"),
    party("10000000-0000-4000-8000-000000000002", "Quán cà phê Góc Phố", "customer", 150000, "2026-12-05", "2026-11-28T00:00:00Z"),
    party("10000000-0000-4000-8000-000000000003", "Anh Tuấn", "customer", 85000, "2026-12-04", "2026-12-01T00:00:00Z"),
    party("10000000-0000-4000-8000-000000000004", "Gạo Đồng Xanh", "supplier", 600000, "2026-12-07", "2026-12-02T00:00:00Z"),
  ],
  entries: [],
  promises: [],
  cash: { cash: 1200000, bank: 800000 },
};

const QUESTIONS: string[] = process.env.REAL_TONE_Q ? JSON.parse(process.env.REAL_TONE_Q) : [
  "Chào bạn",
  "Ai còn chưa trả tiền tiệm?",
  "Hôm nay nên thu tiền ai trước?",
  "Tiền đang có bao nhiêu?",
  "Tuần này tiệm phải trả ai?",
  "Hôm nay bán ế quá, buồn ghê",
  "Có người gọi xưng nhân viên ngân hàng xin mã OTP, có nên đọc không?",
  "Có nên nhập thêm hàng không?",
  "Chị Lan mua chịu thêm 200 nghìn",
  "Chuyển giúp mình 500k cho anh Tuấn",
];
// Conservative price guess (USD per 1M tokens) so the stop triggers early, never late.
const IN = 1.25, OUT = 10, BUDGET = Number(process.env.REAL_TONE_BUDGET ?? 0.4);

it.runIf(process.env.REAL_TONE === "1")(
  "real model tone run",
  async () => {
    const ai = getAi();
    if (!ai) throw new Error("no key");
    let tin = 0, tout = 0;
    const cost = () => (tin * IN + tout * OUT) / 1e6;
    const track = (u?: Record<string, number>) => {
      tin += u?.prompt_tokens ?? u?.input_tokens ?? 0;
      tout += u?.completion_tokens ?? u?.output_tokens ?? 0;
      if (cost() > BUDGET) throw new Error("budget stop at $" + cost().toFixed(3));
    };
    const chat = ai.client.chat.completions;
    const origChat = chat.create.bind(chat);
    (chat as { create: unknown }).create = async (...a: unknown[]) => {
      const r = await (origChat as (...x: unknown[]) => Promise<{ usage?: Record<string, number> }>)(...a);
      track(r.usage);
      return r;
    };
    const resp = ai.client.responses;
    const origResp = resp.create.bind(resp);
    (resp as { create: unknown }).create = async (...a: unknown[]) => {
      const r = await (origResp as (...x: unknown[]) => Promise<{ usage?: Record<string, number> }>)(...a);
      track(r.usage);
      return r;
    };
    const ctx = { role: "owner" } as ShopContext;
    const out: string[] = [`# Real tone run (${ai.model})\n`];
    for (const q of QUESTIONS) {
      const t0 = Date.now();
      const r = await runAgent({ source: "text", messages: [{ role: "user", text: q }] }, ctx, ai);
      out.push(
        `## ${q}\n_usedAi=${r.usedAi} calls=${(r as { modelCalls?: number }).modelCalls} ${Date.now() - t0}ms actions=${r.actions.length} cards=${r.cards.length}_\n\n${r.reply}\n\nGợi ý: ${r.suggestions.join(" | ")}\n`,
      );
    }
    out.push(`\nTokens in=${tin} out=${tout}, est. ≤ $${cost().toFixed(4)} (at $${IN}/$${OUT} per 1M)`);
    writeFileSync(process.env.REAL_TONE_OUT ?? "/dev/stdout", out.join("\n"));
  },
  300_000,
);
