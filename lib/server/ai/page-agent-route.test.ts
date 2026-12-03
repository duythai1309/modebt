import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { request, type APIRequestContext } from "@playwright/test";
import type { CustomerSummary } from "@/lib/contracts";
const state = vi.hoisted(() => ({
  saved: vi.fn(async (context: unknown, actions: unknown[]) => {
    void context;
    return actions;
  }),
  id: "00000000-0000-4000-8000-000000000001",
}));
vi.mock("@/lib/server/auth", () => ({
  requireShop: async () => ({
    role: "owner",
    shop: { id: "shop-a" },
    userId: "page-http-mock",
  }),
}));
vi.mock("./client", async (original) => ({
  ...(await original<typeof import("./client")>()),
  getAi: () => null,
}));
vi.mock("./agent-actions", () => ({ saveActions: state.saved }));
vi.mock("./agent-plans", () => ({
  savePlans: async (context: unknown, r: { cards: unknown[] }) => {
    void context;
    return r.cards;
  },
}));
vi.mock("./agent-tools", async (original) => ({
  ...(await original<typeof import("./agent-tools")>()),
  loadAgentLedger: async () => ({
    now: "2026-12-03T03:00:00Z",
    parties: [
      {
        id: state.id,
        name: "Cô Lan",
        role: "customer",
        balance: 70000,
        phone: null,
        note: null,
        createdAt: "2026-01-01",
        nextDue: null,
        oldestUnpaidAt: null,
        lastPaymentAt: null,
        risk: { score: 0, level: "low", reasons: [], explanation: "" },
      } as CustomerSummary,
    ],
    entries: [],
    promises: [],
    cash: { cash: 300000, bank: 0 },
  }),
}));
import { POST } from "@/app/api/ai/agent/route";
let server: Server;
let client: APIRequestContext;
beforeAll(async () => {
  // Real HTTP -> real route/schema/agent/tools; only authentication, store and persistence are fake.
  // No Next dev, .env.local, OpenAI request or Supabase connection.
  server = createServer(async (incoming, outgoing) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
      const response = await POST(
        new Request("http://127.0.0.1:3180/api/ai/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: Buffer.concat(chunks).toString(),
        }),
      );
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(await response.text());
    } catch {
      outgoing.writeHead(500);
      outgoing.end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(3180, "127.0.0.1", resolve);
  });
  client = await request.newContext({ baseURL: "http://127.0.0.1:3180" });
});
afterAll(async () => {
  await client?.dispose();
  await new Promise<void>((resolve) => server?.close(() => resolve()));
});
const body = (text: string, partyId = state.id) => ({
  messages: [{ role: "user", text }],
  pageContext: {
    path: "/customers/" + partyId,
    title: "Cô Lan",
    kind: "customer",
    partyId,
    summary: "Tổng 999.000.000đ",
  },
});
it("HTTP mock 3180: reads the current customer and returns a proposal without confirming", async () => {
  const read = await client.post("/api/ai/agent", {
    data: body("khách này còn nợ bao nhiêu?"),
  });
  expect(read.status()).toBe(200);
  expect(await read.json()).toMatchObject({
    usedAi: false,
    cards: [{ type: "party", party: { id: state.id, balance: 70000 } }],
    actions: [],
  });
  const write = await client.post("/api/ai/agent", {
    data: body("ghi thêm 50k"),
  });
  expect(write.status()).toBe(200);
  expect(await write.json()).toMatchObject({
    usedAi: false,
    actions: [
      {
        id: expect.stringMatching(/^mock-/),
        kind: "entry",
        entry: { partyId: state.id, amount: 50000 },
      },
    ],
  });
  expect(state.saved).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.arrayContaining([
      expect.objectContaining({ id: expect.stringMatching(/^mock-/) }),
    ]),
    "text",
  );
});
it("HTTP mock 3180: foreign id is ignored, malformed context rejected, old client still works", async () => {
  const invalid = await client.post("/api/ai/agent", {
    data: body(
      "khách này còn bao nhiêu?",
      "00000000-0000-4000-8000-000000000099",
    ),
  });
  expect(invalid.status()).toBe(200);
  expect((await invalid.json()).actions).toEqual([]);
  const malformed = await client.post("/api/ai/agent", {
    data: body("khách này?", "invalid"),
  });
  expect(malformed.status()).toBe(400);
  const old = await client.post("/api/ai/agent", {
    data: { messages: [{ role: "user", text: "Tiền đang có bao nhiêu?" }] },
  });
  expect(old.status()).toBe(200);
  expect(await old.json()).toMatchObject({
    usedAi: false,
    cards: [{ type: "totals" }],
  });
});
