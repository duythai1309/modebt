import { describe, it, expect, vi } from "vitest";
import { ChatSession, chatMessages, chatRoute, type ChatTurn } from "./chat";
import type { ChatResponse } from "../shared/contracts";
const response: ChatResponse = {
  answer: "Mình gợi ý xem sổ khách.",
  links: [],
  suggestions: [],
  usedAi: false,
  askBuy: null,
  offers: [],
};
describe("session-only chat", () => {
  it("sends history with at most 20 messages, last user, bounded content", () => {
    const turns: ChatTurn[] = Array.from({ length: 30 }, (_, i) => ({
      id: i,
      question: "q" + i,
      status: "done",
      response: { ...response, answer: "a".repeat(2000) },
    }));
    const msgs = chatMessages(turns, " Câu mới ");
    expect(msgs).toHaveLength(20);
    expect(msgs.at(-1)).toEqual({ role: "user", content: "Câu mới" });
    expect(msgs.every((m) => m.content.length <= 1000)).toBe(true);
    expect(msgs[0].content).toBe("a".repeat(1000));
  });
  it("prevents concurrent sends and retries failed turns without a duplicate user bubble", async () => {
    const transport = vi
      .fn()
      .mockRejectedValueOnce(new Error("Mạng đang lỗi"))
      .mockResolvedValueOnce(response);
    const s = new ChatSession(transport);
    expect(s.send("Khách nào?")).toBe(true);
    expect(s.send("Gửi hai lần")).toBe(false);
    expect(s.getSnapshot().busy).toBe(true);
    await vi.waitFor(() =>
      expect(s.getSnapshot().turns[0].status).toBe("error"),
    );
    expect(s.retry(s.getSnapshot().turns[0].id)).toBe(true);
    await vi.waitFor(() =>
      expect(s.getSnapshot().turns[0].status).toBe("done"),
    );
    expect(s.getSnapshot().turns).toHaveLength(1);
    expect(transport.mock.calls[1][0].messages).toEqual([
      { role: "user", content: "Khách nào?" },
    ]);
  });
  it("clears input and ignores a late response after a new conversation", async () => {
    let done!: (r: ChatResponse) => void;
    const transport = vi.fn(
      (_r, _signal) =>
        new Promise<ChatResponse>((r) => {
          done = r;
        }),
    );
    const s = new ChatSession(transport);
    s.setInput("Đang gõ");
    s.send("Tiền đâu?");
    s.clear();
    expect(transport.mock.calls[0][1].aborted).toBe(true);
    done(response);
    await Promise.resolve();
    expect(s.getSnapshot()).toEqual({ turns: [], busy: false, input: "" });
  });
  it("keeps history across views but clears it when the shop/user scope changes", async () => {
    const s = new ChatSession(async () => response);
    s.setScope("shop-a:user-a");
    s.send("Khách nào?");
    await vi.waitFor(() => expect(s.getSnapshot().busy).toBe(false));
    s.setScope("shop-a:user-a");
    expect(s.getSnapshot().turns).toHaveLength(1);
    s.setScope("shop-b:user-a");
    expect(s.getSnapshot().turns).toEqual([]);
  });
  it("does not send empty/oversized questions or accept an empty answer", async () => {
    const f = vi.fn().mockResolvedValue({ ...response, answer: "" });
    const s = new ChatSession(f);
    expect(s.send(" ")).toBe(false);
    expect(s.send("a".repeat(1001))).toBe(false);
    expect(f).not.toHaveBeenCalled();
    s.send("Hỏi thử");
    await vi.waitFor(() =>
      expect(s.getSnapshot().turns[0].status).toBe("error"),
    );
  });
});
describe("web-to-native link routing", () => {
  it.each([
    ["/cashflow", "/drawer"],
    ["/reports", "/reports"],
    ["/import", "/scan-book"],
  ] as const)("maps %s safely", (href, native) =>
    expect(chatRoute(href)).toBe(native),
  );
  it("maps both party roles and hides import for viewer", () => {
    const id = "00000000-0000-4000-8000-000000000003";
    expect(chatRoute("/customers/" + id)).toEqual({
      pathname: "/party",
      params: { id, role: "customer" },
    });
    expect(chatRoute("/suppliers/" + id)).toEqual({
      pathname: "/party",
      params: { id, role: "supplier" },
    });
    expect(chatRoute("/import", false)).toBeNull();
  });
  it.each([
    "https://example.com",
    "javascript:alert(1)",
    "/customers/../settings",
    "/unknown",
    "constructor",
    "__proto__",
  ])("ignores unrecognized link %s", (href) =>
    expect(chatRoute(href)).toBeNull(),
  );
});
