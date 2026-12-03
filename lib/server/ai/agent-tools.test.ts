import { describe, expect, it } from "vitest";
import { agentTools, executeAgentTool, toolSchema } from "./agent-tools";
import { mockAgent } from "@/lib/core/agent-mock";
import type { AgentRequest, CustomerSummary } from "@/lib/contracts";
import type { ShopContext } from "../store";
const ctx = { role: "owner", shop: { id: "s" } } as ShopContext;
const parties = ["Lan Anh", "Lan Chi", "Đại lý Thành Công"].map((name, i) => ({
  id: "00000000-0000-4000-8000-00000000000" + i,
  name,
  balance: 120000,
  role: i === 2 ? "supplier" : "customer",
})) as CustomerSummary[];
const ledger = { now: "2026-12-02T17:01:00Z", parties };
const req = (text: string): AgentRequest => ({
  source: "text",
  messages: [{ role: "user", text }],
});
describe("executor", () => {
  it("offers only read tools to viewers and rejects a forged write", async () => {
    expect(agentTools(true)).toHaveLength(17); // vòng 16: + ask_user; + momo_products (chỉ đọc)
    const r = await executeAgentTool(
      "record_entry",
      {},
      req("ghi Lan mua chịu 50k"),
      { ...ctx, role: "viewer" },
      ledger,
    );
    expect(r.actions).toEqual([]);
    expect(r.reply).toContain("quyền xem");
  });
  it("rejects invented arguments and ambiguous identities", async () => {
    expect(() => toolSchema("record_entry").parse({ amount: 500 })).toThrow();
    const r = await executeAgentTool(
      "record_entry",
      { partyName: "Lan" },
      req("ghi Lan mua chịu 50k"),
      ctx,
      ledger,
    );
    expect(r.actions[0].entry?.partyId).toBeNull();
    expect(r.actions[0].candidates.map((c) => c.name)).toEqual([
      "Lan Anh",
      "Lan Chi",
    ]);
    expect(
      (
        await executeAgentTool(
          "record_entry",
          { partyName: "Khác" },
          req("ghi Lan mua chịu 50k"),
          ctx,
          ledger,
        )
      ).actions,
    ).toEqual([]);
  });
  it.each([
    ["hẹn Lan Anh trả 20k cuối tháng", "promise"],
    ["nhắc Lan Anh trả 200k", "reminder"],
    ["thêm khách Tiệm Mới", "party"],
    ["nhập 2 thùng của Đại lý Thành Công 600k hạn 15 ngày", "entry"],
  ])("builds an editable proposal for %s", (text, kind) => {
    const [a] = mockAgent(req(text), ledger).actions;
    expect(a.kind).toBe(kind);
    if (a.promise) expect(a.promise.dueDate).toBe("2026-12-31");
    if (a.entry)
      expect(a.entry).toMatchObject({
        partyId: parties[2].id,
        kind: "purchase",
        dueDate: "2026-12-18",
      });
  });
  it.each([
    ["hôm nay ai hẹn trả?", "due_list"],
    ["tuần này cần trả bao nhiêu?", "due_list"],
    ["số dư của Lan Anh", "party"],
    ["tiền đang có", "totals"],
  ])("reads %s", (text, type) => {
    expect(mockAgent(req(text), ledger).cards[0].type).toBe(type);
  });
});
describe("command grounding", () => {
  it("acts on the person's words when the model paraphrases the command", async () => {
    const r = await executeAgentTool(
      "draft_reminder",
      { partyName: "Lan Anh", commandText: "Nhắc Lan Anh thanh toán." },
      req("nhắc Lan Anh trả tiền"),
      ctx,
      ledger,
    );
    expect(r.actions[0]?.kind).toBe("reminder");
  });
});
