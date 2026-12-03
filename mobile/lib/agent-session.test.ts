import { expect, it, vi } from "vitest";
import { AgentSession, RECENT_SYNC_MS, agentStorageKey, visibleAgentState, type AgentTurn } from "./agent-session";
import type {
  AgentResponse,
  ConfirmResult,
  ProposedAction,
} from "../shared/contracts";
const party = "00000000-0000-4000-8000-000000000003";
function action(): ProposedAction {
  return {
    id: "action",
    kind: "entry",
    title: "Nhận tiền",
    lines: [],
    entry: {
      partyId: party,
      partyName: "Quán cơm Bình Dân",
      role: "customer",
      kind: "payment",
      amount: 70000,
      note: null,
      dueDate: null,
    },
    candidates: [],
    warnings: [],
    expiresAt: "2026-12-02T10:15:00Z",
  };
}
function fixture(a = action()) {
  const memory = new Map<string, string>();
  const response: AgentResponse = {
    reply: "Bạn kiểm tra trước khi ghi nhé.",
    actions: [a],
    cards: [],
    toolsUsed: [],
    suggestions: [],
    usedAi: false,
  };
  const result: ConfirmResult = {
    actionId: a.id,
    kind: a.kind,
    summary: "Đã ghi.",
    undo: { entryId: "entry" },
  };
  const deps = {
    key: agentStorageKey("shop", "2026-12-02"),
    storage: {
      getItem: vi.fn(async (k: string) => memory.get(k) ?? null),
      setItem: vi.fn(async (k: string, v: string) => {
        memory.set(k, v);
      }),
    },
    canWrite: () => true,
    now: () => Date.parse("2026-12-02T10:00:00Z"),
    refresh: vi.fn().mockResolvedValue(undefined),
    share: vi.fn().mockResolvedValue(undefined),
    agent: vi.fn().mockResolvedValue(response),
    confirmAction: vi.fn().mockResolvedValue(result),
    cancelAction: vi.fn().mockResolvedValue({ ok: true }),
    voidEntry: vi.fn().mockResolvedValue({}),
  };
  return { deps, memory, session: new AgentSession(deps), response, result };
}
it("sending proposes only; edits apply at confirmation, repeated confirm/undo are idempotent", async () => {
  const f = fixture();
  await f.session.send("Quán cơm Bình Dân trả 70k", "voice");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  expect(f.deps.agent.mock.calls[0][0].source).toBe("voice");
  f.session.edit("action", { amount: 60000 });
  await Promise.all([f.session.confirm("action"), f.session.confirm("action")]);
  await f.session.confirm("action");
  expect(f.deps.confirmAction).toHaveBeenCalledExactlyOnceWith(
    "action",
    expect.objectContaining({ amount: 60000, partyId: party }),
  );
  expect(f.session.actionState("action").status).toBe("done");
  expect(f.deps.refresh).toHaveBeenCalledOnce();
  await Promise.all([f.session.undo("action"), f.session.undo("action")]);
  await f.session.undo("action");
  expect(f.deps.voidEntry).toHaveBeenCalledOnce();
  expect(f.session.actionState("action").status).toBe("cancelled");
  expect(f.deps.refresh).toHaveBeenCalledTimes(2);
});
it("ambiguous names require an explicit valid-role selection; invalid dates/amounts never send writes", async () => {
  const a = action();
  a.entry!.partyId = null;
  a.candidates = [
    {
      partyId: party,
      name: "Quán cơm Bình Dân",
      role: "customer",
      balance: 70000,
    },
  ];
  const f = fixture(a);
  await f.session.send("Quán cơm trả 70k");
  await f.session.confirm("action");
  expect(f.session.actionState("action").status).toBe("error");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  f.session.edit("action", { partyId: party, amount: 0 });
  await f.session.confirm("action");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  f.session.edit("action", { amount: 50000, dueDate: "2026-02-30" });
  await f.session.confirm("action");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  f.session.edit("action", { dueDate: null });
  await f.session.confirm("action");
  expect(f.deps.confirmAction).toHaveBeenCalledOnce();
});
it("viewer, expired, cancelled and unknown actions cannot write", async () => {
  const f = fixture();
  await f.session.send("Ghi khoản");
  f.deps.canWrite = () => false;
  await f.session.confirm("action");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  f.deps.canWrite = () => true;
  f.deps.now = () => Date.parse("2026-12-03T00:00:00Z");
  await f.session.confirm("action");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  f.deps.now = () => Date.parse("2026-12-02T10:00:00Z");
  await f.session.cancel("action");
  await f.session.cancel("action");
  await f.session.confirm("action");
  expect(f.deps.cancelAction).toHaveBeenCalledOnce();
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  await f.session.confirm("unknown");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
});
it("keeps local history beyond 20 turns while bounding model context to 20", async () => {
  const f = fixture();
  for (let i = 0; i < 13; i++) await f.session.send("Hỏi " + i);
  expect(f.session.getSnapshot().turns).toHaveLength(26);
  expect(
    f.deps.agent.mock.calls.at(-1)![0].messages.length,
  ).toBeLessThanOrEqual(20);
  expect(f.deps.agent.mock.calls.at(-1)![0].messages.at(-1).role).toBe("user");
  await vi.waitFor(() =>
    expect(JSON.parse(f.memory.get(f.deps.key)!).turns).toHaveLength(26),
  );
  const restored = new AgentSession(f.deps);
  await restored.load();
  expect(restored.getSnapshot().turns).toHaveLength(26);
  const other = new AgentSession({
    ...f.deps,
    key: agentStorageKey("other", "2026-12-02"),
  });
  await other.load();
  expect(other.getSnapshot().turns).toEqual([]);
});
it("reset ignores a late response and clears stored turns", async () => {
  const f = fixture();
  let complete!: (r: AgentResponse) => void;
  f.deps.agent.mockImplementationOnce(
    () =>
      new Promise((r) => {
        complete = r;
      }),
  );
  const sending = f.session.send("Hỏi");
  await vi.waitFor(() => expect(f.deps.agent).toHaveBeenCalled());
  f.session.reset();
  complete(f.response);
  await sending;
  expect(f.session.getSnapshot().turns).toEqual([]);
  expect(f.deps.agent.mock.calls[0][1].aborted).toBe(true);
  await vi.waitFor(() =>
    expect(JSON.parse(f.memory.get(f.deps.key)!).turns).toEqual([]),
  );
});
it("retries storage failure and shares only after reminder confirmation", async () => {
  const a: ProposedAction = {
    ...action(),
    kind: "reminder",
    entry: undefined,
    reminder: {
      customerId: party,
      customerName: "Quán cơm",
      tone: "gentle",
      message: "Lời nhắc",
      balance: 70000,
    },
  };
  const f = fixture(a);
  f.result.undo = null;
  f.result.reminder = { message: "Lời nhắc", shareUrl: "", phone: null };
  f.deps.storage.getItem.mockRejectedValueOnce(new Error("offline"));
  await f.session.load();
  expect(f.session.getSnapshot().error).not.toBeNull();
  await f.session.send("Nhắc quán cơm");
  expect(f.deps.share).not.toHaveBeenCalled();
  await f.session.confirm(a.id);
  expect(f.deps.share).toHaveBeenCalledOnce();
  expect(f.session.getSnapshot().turns[0]).toMatchObject({
    role: "user",
    source: "text",
  } satisfies Partial<AgentTurn>);
});
it("a remounted provider waits for the previous instance's pending storage writes", async () => {
  const f = fixture();
  let release!: () => void;
  f.deps.storage.setItem.mockImplementationOnce(
    (key, value) =>
      new Promise<void>((resolve) => {
        release = () => {
          f.memory.set(key, value);
          resolve();
        };
      }),
  );
  await f.session.send("Hỏi rồi đóng màn ngay");
  await vi.waitFor(() => expect(release).toBeDefined());
  const restored = new AgentSession(f.deps);
  const loading = restored.load();
  expect(restored.getSnapshot().busy).toBe(false);
  expect(restored.getSnapshot().hydrating).toBe(true);
  release();
  await loading;
  expect(restored.getSnapshot().turns).toHaveLength(2);
});
it("restores an interrupted confirmation as pending and retries the same action ID", async () => {
  const f = fixture();
  await f.session.send("Ghi khoản");
  await vi.waitFor(() =>
    expect(JSON.parse(f.memory.get(f.deps.key)!).turns).toHaveLength(2),
  );
  f.memory.set(
    f.deps.key,
    JSON.stringify({
      turns: f.session.getSnapshot().turns,
      actions: {
        action: {
          status: "confirming",
          edits: { partyId: party, amount: 50000, dueDate: null },
        },
      },
    }),
  );
  const restored = new AgentSession(f.deps);
  await restored.load();
  expect(restored.actionState("action")).toMatchObject({
    status: "pending",
    edits: { amount: 50000 },
  });
  await restored.confirm("action");
  expect(f.deps.confirmAction).toHaveBeenCalledExactlyOnceWith(
    "action",
    expect.objectContaining({ amount: 50000 }),
  );
});
it("an entry without a known party or candidates defaults to explicit createParty", async () => {
  const a = action();
  a.entry = {
    ...a.entry!,
    partyId: null,
    partyName: "Anh Tuấn",
    kind: "credit",
    amount: 50000,
    dueDate: "2026-12-04",
  };
  const f = fixture(a);
  await f.session.send("Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả");
  expect(f.session.actionState(a.id).edits).toMatchObject({
    createParty: true,
    partyId: null,
    amount: 50000,
    dueDate: "2026-12-04",
  });
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  await f.session.confirm(a.id);
  expect(f.deps.confirmAction).toHaveBeenCalledWith(
    a.id,
    expect.objectContaining({ createParty: true, partyId: null }),
  );
});
it("image turns keep previews in memory, send multipart history, and clean upload without writing before confirm", async () => {
  const f = fixture(),
    form = new FormData(),
    dispose = vi.fn();
  const extra = Object.assign(f.deps, {
    prepareImage: vi.fn().mockResolvedValue({ form, dispose }),
    agentImage: vi.fn().mockResolvedValue(f.response),
  });
  await f.session.sendImage("blob:preview", "Ghi hoá đơn này hạn 15 ngày");
  expect(extra.agentImage).toHaveBeenCalledWith(
    form,
    expect.any(AbortSignal),
    expect.any(Function),
  );
  expect(extra.agent).not.toHaveBeenCalled();
  expect(extra.confirmAction).not.toHaveBeenCalled();
  expect(form.get("text")).toBe("Ghi hoá đơn này hạn 15 ngày");
  expect(JSON.parse(String(form.get("messages")))[0].text).toContain("hoá đơn");
  expect(f.session.getSnapshot().turns[0]).toMatchObject({
    source: "image",
    image: "blob:preview",
  });
  expect(dispose).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(extra.storage.setItem).toHaveBeenCalled());
  expect([...f.memory.values()].join("")).not.toContain("blob:preview");
  const reloaded = new AgentSession(extra);
  await reloaded.load();
  expect(reloaded.getSnapshot().turns[0]).toMatchObject({ source: "image" });
});
it("reset while image preparation is in flight discards stale image without sending", async () => {
  const f = fixture();
  let resolve!: (v: { form: FormData; dispose: () => void }) => void;
  const extra = Object.assign(f.deps, {
    prepareImage: vi.fn(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    ),
    agentImage: vi.fn(),
  });
  const flight = f.session.sendImage("file://invoice.jpg");
  await vi.waitFor(() => expect(extra.prepareImage).toHaveBeenCalled());
  f.session.reset();
  const dispose = vi.fn();
  resolve({ form: new FormData(), dispose });
  await flight;
  expect(extra.agentImage).not.toHaveBeenCalled();
  expect(dispose).toHaveBeenCalledOnce();
  expect(f.session.getSnapshot().turns).toEqual([]);
});
it("image upload failure is recoverable, releases the prepared file and never confirms", async () => {
  const f = fixture(),
    dispose = vi.fn();
  const extra = Object.assign(f.deps, {
    prepareImage: vi.fn().mockResolvedValue({ form: new FormData(), dispose }),
    agentImage: vi.fn().mockRejectedValue(new Error("Chưa đọc được ảnh")),
  });
  await f.session.sendImage("file://invoice.jpg");
  expect(f.session.getSnapshot()).toMatchObject({
    busy: false,
    error: "Chưa đọc được ảnh",
  });
  expect(dispose).toHaveBeenCalledOnce();
  expect(extra.confirmAction).not.toHaveBeenCalled();
});
it("picker rejection becomes a visible hook error without unhandled rejection; reset ignores stale picker", async () => {
  const f = fixture();
  const extra = Object.assign(f.deps, {
    pickImage: vi.fn().mockRejectedValue(new Error("Cần quyền máy ảnh")),
  });
  expect(await f.session.pickImage("camera")).toBeNull();
  expect(f.session.getSnapshot().error).toBe("Cần quyền máy ảnh");
  let finish!: (uri: string) => void;
  extra.pickImage.mockImplementation(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  const pending = f.session.pickImage("library");
  f.session.reset();
  finish("blob:stale");
  expect(await pending).toBeNull();
});

it("renders a draft immediately, refuses confirm after stream failure and replaces it with final IDs", async () => {
  const f = fixture();
  const draft = {
    ...f.response,
    actions: [{ ...action(), id: "draft-action", draft: true }],
  };
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const s = new AgentSession({
    ...f.deps,
    prepareImage: async () => ({ form: new FormData(), dispose: () => {} }),
    agentImage: async (_form, _signal, onEvent) => {
      onEvent?.({ stage: "draft", response: draft });
      await pending;
      return f.response;
    },
  });
  const sending = s.sendImage("data:image/jpeg;base64,AA==");
  await vi.waitFor(() =>
    expect(
      s
        .getSnapshot()
        .turns.some(
          (t) => t.role === "assistant" && t.response.actions[0]?.draft,
        ),
    ).toBe(true),
  );
  await s.confirm("draft-action");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  finish();
  await sending;
  expect(
    s.getSnapshot().turns.filter((t) => t.role === "assistant"),
  ).toHaveLength(1);
  expect(s.getSnapshot().turns.at(-1)).toMatchObject({
    response: { actions: [{ id: "action" }] },
  });
});

it("B2 history keys do not change at midnight", () => {
  expect(agentStorageKey("shop", "2026-12-02")).toBe(
    agentStorageKey("shop", "2026-12-03"),
  );
});
it("B1 loads and merges remote history and authoritative confirmed state", async () => {
  const f = fixture();
  const turn = {
    id: "remote",
    role: "assistant" as const,
    response: f.response,
    createdAt: "2026-12-02T03:00:00Z",
  };
  const s = new AgentSession({
    ...f.deps,
    getHistory: async () => ({
      turns: [turn],
      actions: {
        [f.response.actions[0].id]: { status: "done", result: f.result },
      },
      nextCursor: null,
    }),
    appendHistory: async () => ({ ok: true as const }),
  });
  await s.load();
  expect(s.getSnapshot().turns).toContainEqual(turn);
  expect(s.actionState(f.response.actions[0].id).status).toBe("done");
  await s.confirm(f.response.actions[0].id);
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
});

it("B1 finished turns append once and remote/local cache merge preserves both devices", async () => {
  const f = fixture();
  const server: {
    id: string;
    role: "user";
    text: string;
    source: "text";
    createdAt: string;
  }[] = [
    {
      id: "phone",
      role: "user",
      text: "Câu từ điện thoại",
      source: "text",
      createdAt: "2026-12-01T00:00:00Z",
    },
  ];
  const append = vi.fn(async (body: { turns: AgentTurn[] }) => {
    void body;
    return { ok: true as const };
  });
  const get = vi.fn(async () => ({
    turns: server,
    actions: {},
    nextCursor: null,
  }));
  const s = new AgentSession({
    ...f.deps,
    getHistory: get,
    appendHistory: append,
  });
  await s.load();
  await s.send("Câu từ máy tính");
  expect(
    s
      .getSnapshot()
      .turns.some((t) => t.role === "user" && t.text === "Câu từ điện thoại"),
  ).toBe(true);
  expect(append).toHaveBeenCalled();
  const sent = append.mock.calls.flatMap(
    (c) => (c[0] as unknown as { turns: AgentTurn[] })?.turns ?? [],
  );
  expect(
    sent.filter((t) => t.role === "user" && t.text === "Câu từ máy tính"),
  ).toHaveLength(1);
});
it("B1 offline cached proposals fail closed until server state can be checked", async () => {
  const f = fixture();
  await f.session.send("Ghi khoản");
  const s = new AgentSession({
    ...f.deps,
    getHistory: async () => {
      throw new Error("offline");
    },
    appendHistory: async () => ({ ok: true as const }),
  });
  await s.load();
  expect(s.actionState("action").status).toBe("unavailable");
  await s.confirm("action");
  expect(f.deps.confirmAction).not.toHaveBeenCalled();
  expect(s.getSnapshot().turns).toHaveLength(2);
});

/** Fake /api/ai/history: append-only like agent_turns, returns the latest 50. */
function historyServer(initial: AgentTurn[] = []) {
  const rows = [...initial] as AgentTurn[];
  return {
    rows,
    getHistory: vi.fn(async () => ({
      turns: JSON.parse(JSON.stringify(rows.slice(-50))),
      actions: {},
      nextCursor: null,
    })),
    appendHistory: vi.fn(async (body: { turns: unknown[] }) => {
      for (const t of body.turns as AgentTurn[])
        if (!rows.some((r) => r.id === t.id)) rows.push(t);
      return { ok: true as const };
    }),
  };
}
const oldTurn = (id: string, text: string, at: string): AgentTurn => ({
  id,
  role: "user",
  text,
  source: "text",
  createdAt: at,
});

it("Trò chuyện mới survives reopening: server history does not bring the old conversation back", async () => {
  const f = fixture();
  let clock = Date.parse("2026-12-03T09:00:00Z");
  const server = historyServer([
    oldTurn("old-1", "Câu cũ hôm qua", "2026-12-02T08:00:00Z"),
  ]);
  const deps = { ...f.deps, now: () => (clock += 1000), ...server };
  const a = new AgentSession(deps);
  await a.load();
  expect(a.getSnapshot().turns.map((t) => t.id)).toEqual(["old-1"]);
  a.reset();
  await a.send("Câu mới");
  await a.syncHistory();
  const fresh = a.getSnapshot().turns;
  expect(fresh.some((t) => t.id === "old-1")).toBe(false);
  expect(fresh.find((t) => t.role === "user")).toMatchObject({ text: "Câu mới" });
  a.dispose();

  // Reopen the page (same browser storage): still only the new conversation.
  const b = new AgentSession(deps);
  await b.load();
  expect(b.getSnapshot().turns.some((t) => t.id === "old-1")).toBe(false);
  expect(b.getSnapshot().turns.map((t) => t.role)).toEqual(["user", "assistant"]);
  expect(b.getSnapshot().turns.some((t) => t.id.startsWith("reset-"))).toBe(false);

  // Another device / cleared browser storage: the server mark hides the old conversation too.
  f.memory.clear();
  const c = new AgentSession(deps);
  await c.load();
  expect(c.getSnapshot().turns.some((t) => t.id === "old-1")).toBe(false);
  expect(c.getSnapshot().turns.find((t) => t.role === "user")).toMatchObject({ text: "Câu mới" });
});

it("Trò chuyện mới with no new message stays empty after reload and on tab focus", async () => {
  const f = fixture();
  const server = historyServer([oldTurn("old-1", "Câu cũ", "2026-12-02T08:00:00Z")]);
  const deps = { ...f.deps, ...server };
  const a = new AgentSession(deps);
  await a.load();
  a.reset();
  await a.syncHistory(); // tab focus
  expect(a.getSnapshot().turns).toEqual([]);
  expect(server.rows.some((t) => t.id.startsWith("reset-"))).toBe(true);
  a.dispose();
  const b = new AgentSession(deps);
  await b.load();
  await b.syncHistory();
  expect(b.getSnapshot().turns).toEqual([]);
});

it("tab focus sync never shows the thinking state (busy stays false)", async () => {
  const f = fixture();
  const server = historyServer([oldTurn("old-1", "Câu cũ", "2026-12-02T08:00:00Z")]);
  let release!: () => void;
  const slow = vi.fn(async () => {
    await new Promise<void>((r) => (release = r));
    return server.getHistory();
  });
  const s = new AgentSession({ ...f.deps, ...server });
  await s.load();
  const busy: boolean[] = [];
  s.subscribe(() => busy.push(s.getSnapshot().busy));
  (s as unknown as { deps: { getHistory: unknown } }).deps.getHistory = slow;
  const sync = s.syncHistory();
  await vi.waitFor(() => expect(slow).toHaveBeenCalled());
  expect(s.getSnapshot().busy).toBe(false);
  release();
  await sync;
  expect(busy.every((b) => b === false)).toBe(true);
  expect(s.getSnapshot().turns.map((t) => t.id)).toEqual(["old-1"]);
});

it("reset during an in-flight sync does not merge stale turns nor block later syncs", async () => {
  const f = fixture();
  const server = historyServer([oldTurn("old-1", "Câu cũ", "2026-12-02T08:00:00Z")]);
  let release!: () => void;
  let calls = 0;
  const s = new AgentSession({
    ...f.deps,
    appendHistory: server.appendHistory,
    getHistory: async () => {
      if (calls++ === 1) await new Promise<void>((r) => (release = r));
      return server.getHistory();
    },
  });
  await s.load();
  const stale = s.syncHistory();
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  s.reset();
  release();
  await stale;
  expect(s.getSnapshot().turns).toEqual([]);
  await s.syncHistory(); // must run (not return the stuck promise) and still stay empty
  expect(calls).toBe(3);
  expect(s.getSnapshot().turns).toEqual([]);
});

function canonicalServer() {
  const rows = new Map<string, import("../shared/contracts").HistoryTurn>();
  const actions: import("../shared/contracts").AgentHistory["actions"] = {};
  let clock = Date.parse("2026-12-02T10:00:00Z");
  let online = true;
  return {
    rows, actions,
    online: (value: boolean) => { online = value; },
    appendHistory: async ({ turns }: { turns: import("../shared/contracts").HistoryTurn[] }) => {
      if (!online) throw new Error("offline");
      for (const t of turns) if (!rows.has(t.id)) {
        rows.set(t.id, { ...t, createdAt: new Date(++clock).toISOString() });
        if (t.role === "assistant") for (const a of t.response.actions) actions[a.id] ??= { status: "pending" };
      }
      return { ok: true as const, turns: turns.map((t) => rows.get(t.id)!) };
    },
    getHistory: async () => {
      if (!online) throw new Error("offline");
      const all = [...rows.values()];
      const reset = all.filter((t) => t.id.startsWith("reset-")).at(-1);
      return { turns: all.slice(-50), actions: { ...actions }, nextCursor: null,
        ...(reset ? { reset: { id: reset.id, createdAt: reset.createdAt! } } : {}) };
    },
  };
}

it("server reset and conversation IDs tolerate opposite device clocks and late old replies", async () => {
  const server = canonicalServer(), f = fixture(), g = fixture();
  const a = new AgentSession({ ...f.deps, ...server, now: () => Date.parse("2026-12-05T10:00:00Z") });
  const b = new AgentSession({ ...g.deps, ...server, key: "skew-phone", now: () => Date.parse("2026-11-29T10:00:00Z") });
  await a.send("Câu cũ");
  a.reset();
  await a.syncHistory();
  await b.load();
  expect(b.getSnapshot().turns).toEqual([]);
  await b.send("Tin mới từ đồng hồ chậm");
  await server.appendHistory({ turns: [{ ...oldTurn("late-old", "Câu cũ đến muộn", "2099-01-01T00:00:00Z"), conversationId: "reset-obsolete" }] });
  await a.syncHistory();
  expect(a.getSnapshot().turns.filter((t) => t.role === "user").map((t) => t.text)).toEqual(["Tin mới từ đồng hồ chậm"]);
  expect(a.getSnapshot().turns.every((t) => t.createdAt!.startsWith("2026-12-02"))).toBe(true);
});

it("offline reset persists through reload and uploads on reconnect before fetching history", async () => {
  const server = canonicalServer(), f = fixture();
  const deps = { ...f.deps, ...server, key: "offline-reset" };
  const a = new AgentSession(deps);
  await a.send("Câu trước khi mất mạng");
  server.online(false);
  a.reset();
  await a.syncHistory();
  a.dispose();
  expect(JSON.parse(f.memory.get(deps.key)!).pendingReset.id).toMatch(/^reset-/);
  const reloaded = new AgentSession(deps);
  await reloaded.load();
  expect(reloaded.getSnapshot().turns).toEqual([]);
  server.online(true);
  await reloaded.syncHistory();
  const other = new AgentSession({ ...fixture().deps, ...server, key: "other-online" });
  await other.load();
  expect(other.getSnapshot().turns).toEqual([]);
  expect(JSON.parse(f.memory.get(deps.key)!).pendingReset).toBeUndefined();
});

it("focus queued during AI request reconciles the other device without losing or duplicating the reply", async () => {
  const server = canonicalServer(), f = fixture(), g = fixture();
  let finish!: (r: AgentResponse) => void;
  const a = new AgentSession({ ...f.deps, ...server, key: "pending-desktop", agent: () => new Promise((r) => { finish = r; }) });
  const b = new AgentSession({ ...g.deps, ...server, key: "pending-phone" });
  const pending = a.send("Máy tính đang hỏi");
  await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
  await b.send("Điện thoại gửi thêm");
  await a.syncHistory();
  expect(a.getSnapshot().busy).toBe(true);
  finish(f.response);
  await pending;
  await vi.waitFor(() => expect(a.getSnapshot().turns.filter((t) => t.role === "user")).toHaveLength(2));
  const ids = a.getSnapshot().turns.map((t) => t.id);
  expect(new Set(ids).size).toBe(4);
  expect(a.getSnapshot().busy).toBe(false);
});

it("final AI reply merges into the live snapshot, replacing its OCR draft only", async () => {
  const f = fixture();
  let finish!: (r: AgentResponse) => void;
  const a = new AgentSession({ ...f.deps, key: "live-snapshot", agent: () => new Promise((r) => { finish = r; }) });
  const pending = a.send("Câu đang gửi");
  await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
  a.getSnapshot().turns = [...a.getSnapshot().turns, oldTurn("remote-during-request", "Từ máy khác", "2026-12-02T10:00:00Z")];
  finish(f.response);
  await pending;
  expect(a.getSnapshot().turns.map((t) => t.id)).toContain("remote-during-request");
  expect(a.getSnapshot().turns).toHaveLength(3);
});

it("confirmed action from another device is done and cannot be confirmed again", async () => {
  const server = canonicalServer(), f = fixture(), g = fixture();
  const a = new AgentSession({ ...f.deps, ...server, key: "confirm-desktop", confirmAction: async () => {
    server.actions.action = { status: "done", result: f.result }; return f.result;
  } });
  const b = new AgentSession({ ...g.deps, ...server, key: "confirm-phone" });
  await a.send("Ghi khoản");
  await b.load();
  expect(b.actionState("action").status).toBe("pending");
  await a.confirm("action");
  await b.syncHistory();
  expect(b.actionState("action").status).toBe("done");
  await b.confirm("action");
  expect(g.deps.confirmAction).not.toHaveBeenCalled();
});

it("hydration masks old cache until the server reset arrives, then reveals only the new conversation", async () => {
  const { visibleAgentState } = await import("./agent-session");
  const f = fixture(), server = canonicalServer();
  const a = new AgentSession({ ...f.deps, ...server, key: "hydrate-old" });
  await a.send("Cache cũ");
  a.dispose();
  const other = new AgentSession({ ...fixture().deps, ...server, key: "reset-other" });
  await other.load(); other.reset(); await other.syncHistory();
  let release!: () => void;
  // Reopened more than RECENT_SYNC_MS after this device last synced: the cache stays masked.
  const later = () => f.deps.now() + RECENT_SYNC_MS + 1;
  const b = new AgentSession({ ...f.deps, now: later, key: "hydrate-old", ...server, getHistory: async () => {
    await new Promise<void>((r) => { release = r; }); return server.getHistory();
  } });
  const loading = b.load();
  await vi.waitFor(() => expect(release).toBeTypeOf("function"));
  expect(visibleAgentState(b.getSnapshot(), true)).toEqual({ turns: [], busy: false, thinking: false, loading: true });
  release(); await loading;
  expect(b.getSnapshot().hydrating).toBe(false);
  expect(b.getSnapshot().turns).toEqual([]);
});

it("account loading and blank/reset assistant turns never become an old bubble or a Thinking indicator", async () => {
  const { visibleAgentState } = await import("./agent-session");
  const f = fixture();
  const state = { turns: [oldTurn("old-account", "Riêng tư", "2026-12-01T00:00:00Z")], busy: true, thinking: true, error: null, actions: {} };
  expect(visibleAgentState(state, false)).toEqual({ turns: [], busy: false, thinking: false, loading: true });
  const empty = { id: "empty", role: "assistant" as const, response: { ...f.response, reply: " ", actions: [] } };
  expect(visibleAgentState({ ...state, busy: false, turns: [empty, { ...empty, id: "reset-hidden" }] }, true).turns).toEqual([]);
  expect(agentStorageKey("shop", undefined, "user-a")).not.toBe(agentStorageKey("shop", undefined, "user-b"));
});

it("a remote reset arriving through an earlier sync invalidates a pending response from the old conversation", async () => {
  const server = canonicalServer(), f = fixture();
  let releaseHistory!: () => void, finishAi!: (r: AgentResponse) => void, hold = false;
  const a = new AgentSession({ ...f.deps, ...server, key: "remote-reset-race", getHistory: async () => {
    if (hold) await new Promise<void>(r => { releaseHistory = r; });
    return server.getHistory();
  }, agent: () => new Promise(r => { finishAi = r; }) });
  await a.load(); hold = true;
  const sync = a.syncHistory();
  await vi.waitFor(() => expect(releaseHistory).toBeTypeOf("function"));
  const sending = a.send("Câu sắp bị bỏ");
  await vi.waitFor(() => expect(finishAi).toBeTypeOf("function"));
  const b = new AgentSession({ ...fixture().deps, ...server, key: "new-chat-elsewhere" });
  await b.load(); b.reset(); await b.syncHistory();
  releaseHistory(); await sync;
  expect(a.getSnapshot().turns).toEqual([]);
  finishAi(f.response); await sending;
  expect(a.getSnapshot().turns).toEqual([]);
  expect(a.getSnapshot().thinking).toBe(false);
});

it("reopening soon after a sync shows the cached conversation at once while history syncs in the background", async () => {
  const f = fixture();
  const first = new AgentSession({ ...f.deps, getHistory: async () => ({ turns: [], actions: {}, nextCursor: null }), appendHistory: async () => ({ ok: true as const }) });
  await first.load();
  await first.send("Tuần này cần trả bao nhiêu?");
  await first.syncHistory();
  await vi.waitFor(() => expect(JSON.parse(f.memory.get(f.deps.key)!).turns).toHaveLength(2));
  first.dispose();
  let release!: () => void;
  const s = new AgentSession({
    ...f.deps,
    getHistory: () => new Promise((resolve) => { release = () => resolve({ turns: [], actions: {}, nextCursor: null }); }),
    appendHistory: async () => ({ ok: true as const }),
  });
  const loading = s.load();
  await vi.waitFor(() => expect(release).toBeDefined());
  expect(visibleAgentState(s.getSnapshot(), true).turns).toHaveLength(2);
  expect(visibleAgentState(s.getSnapshot(), true).loading).toBe(false);
  release();
  await loading;
  expect(visibleAgentState(s.getSnapshot(), true).turns).toHaveLength(2);
});

it("an empty cache stays loading (no welcome flash) until history arrives", async () => {
  const f = fixture();
  let release!: () => void;
  const s = new AgentSession({
    ...f.deps,
    getHistory: () => new Promise((resolve) => { release = () => resolve({ turns: [], actions: {}, nextCursor: null }); }),
    appendHistory: async () => ({ ok: true as const }),
  });
  const loading = s.load();
  await vi.waitFor(() => expect(release).toBeDefined());
  expect(visibleAgentState(s.getSnapshot(), true).loading).toBe(true);
  expect(visibleAgentState(s.getSnapshot(), false).loading).toBe(true);
  release();
  await loading;
  expect(visibleAgentState(s.getSnapshot(), true).loading).toBe(false);
});

it("reopening long after the last sync keeps the cache masked until history arrives", async () => {
  const f = fixture();
  const first = new AgentSession({ ...f.deps, getHistory: async () => ({ turns: [], actions: {}, nextCursor: null }), appendHistory: async () => ({ ok: true as const }) });
  await first.load();
  await first.send("Hôm qua hỏi gì?");
  await first.syncHistory();
  first.dispose();
  let release!: () => void;
  const s = new AgentSession({
    ...f.deps,
    now: () => f.deps.now() + RECENT_SYNC_MS + 1,
    getHistory: () => new Promise((resolve) => { release = () => resolve({ turns: [], actions: {}, nextCursor: null }); }),
    appendHistory: async () => ({ ok: true as const }),
  });
  const loading = s.load();
  await vi.waitFor(() => expect(release).toBeDefined());
  expect(visibleAgentState(s.getSnapshot(), true).turns).toHaveLength(0);
  expect(visibleAgentState(s.getSnapshot(), true).loading).toBe(true);
  release();
  await loading;
});
