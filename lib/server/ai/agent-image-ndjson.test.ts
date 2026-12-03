// Round 15: progressive NDJSON image endpoint (agentImage is faked; no model, no database).
import { beforeEach, expect, it, vi } from "vitest";
import type { AgentImageEvent, AgentResponse } from "@/lib/contracts";
import { HttpError } from "../http";
const fake = vi.hoisted(() => ({ auth: vi.fn(), image: vi.fn() }));
vi.mock("../auth", () => ({ requireShop: fake.auth }));
vi.mock("./agent-image", () => ({ agentImage: fake.image }));
import { POST } from "@/app/api/ai/agent/image/route";
const reply = (draft: boolean): AgentResponse => ({
  reply: "Đọc ảnh",
  cards: [],
  actions: [
    {
      id: draft ? "draft-0" : "8b0f6a52-6c8c-4d3e-9f10-4f1d6f0e2a11",
      ...(draft ? { draft: true } : {}),
      kind: "entry",
      title: "Nhập hàng",
      lines: [],
      candidates: [],
      warnings: [],
      expiresAt: "2026-12-02T01:00:00Z",
    },
  ],
  toolsUsed: [],
  suggestions: [],
  usedAi: true,
});
const request = (accept?: string) => {
  const form = new FormData();
  form.set("image", new File(["x"], "invoice.jpg", { type: "image/jpeg" }));
  return new Request("http://test", {
    method: "POST",
    body: form,
    headers: accept ? { accept } : {},
  });
};
const events = async (res: Response) =>
  (await res.text())
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as AgentImageEvent);
beforeEach(() => {
  vi.clearAllMocks();
  fake.auth.mockResolvedValue({ userId: "u", shop: { id: "s" } });
});
it("streams draft then final as NDJSON when asked", async () => {
  fake.image.mockImplementation(async (_i, _t, _c, onDraft) => {
    onDraft(reply(true));
    return reply(false);
  });
  const res = await POST(request("application/x-ndjson"));
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("application/x-ndjson");
  const [draft, final, ...rest] = await events(res);
  expect(rest).toEqual([]);
  expect(draft).toMatchObject({
    stage: "draft",
    response: { actions: [{ draft: true }] },
  });
  expect(final).toMatchObject({ stage: "final" });
  if (final.stage !== "final") throw Error();
  expect(final.response.actions[0].draft).toBeUndefined();
});
it("fast path sends only final", async () => {
  fake.image.mockResolvedValue(reply(false));
  const list = await events(await POST(request("application/x-ndjson")));
  expect(list.map((e) => e.stage)).toEqual(["final"]);
});
it("a failure after the draft becomes an error event; before any event keeps the HTTP status", async () => {
  fake.image.mockImplementation(async (_i, _t, _c, onDraft) => {
    onDraft(reply(true));
    throw new HttpError(504, "Đọc ảnh vượt thời gian chờ.");
  });
  const list = await events(await POST(request("application/x-ndjson")));
  expect(list.map((e) => e.stage)).toEqual(["draft", "error"]);
  expect(list[1]).toEqual({
    stage: "error",
    error: "Đọc ảnh vượt thời gian chờ.",
  });
  fake.image.mockRejectedValue(new HttpError(502, "Chưa đọc được ảnh."));
  const res = await POST(request("application/x-ndjson"));
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: "Chưa đọc được ảnh." });
});
it("without the Accept header the endpoint is unchanged (single JSON, no draft callback)", async () => {
  fake.image.mockResolvedValue(reply(false));
  const res = await POST(request());
  expect(res.headers.get("content-type")).toContain("application/json");
  expect(await res.json()).toMatchObject({ reply: "Đọc ảnh" });
  expect(fake.image.mock.calls[0][3]).toBeUndefined();
});

it("streams several drafts (Round 15b header draft, then items) before the final", async () => {
  fake.image.mockImplementation(async (_i, _t, _c, onDraft) => {
    onDraft(reply(true));
    onDraft(reply(true));
    return reply(false);
  });
  const list = await events(await POST(request("application/x-ndjson")));
  expect(list.map((e) => e.stage)).toEqual(["draft", "draft", "final"]);
});
