import { beforeEach, expect, it, vi } from "vitest";
import { HttpError } from "../http";
import type { ShopContext } from "../store";
import type { ProposedAction } from "@/lib/contracts";
const auth = vi.hoisted(() => ({ requireShop: vi.fn() }));
vi.mock("../auth", () => auth);
import { GET, POST } from "@/app/api/ai/history/route";
type Row = Record<string, unknown>;
const aid = "10000000-0000-4000-8000-000000000001",
  eid = "20000000-0000-4000-8000-000000000001";
const proposal: ProposedAction = {
  id: aid,
  kind: "entry",
  title: "Ghi Cô Lan 50.000đ",
  entry: {
    partyId: eid,
    partyName: "Cô Lan",
    role: "customer",
    kind: "credit",
    amount: 50000,
    note: null,
    dueDate: null,
  },
  lines: [],
  candidates: [],
  warnings: [],
  expiresAt: "2099-01-01T00:00:00Z",
};
const reply = {
  reply: "Bạn kiểm tra nhé.",
  actions: [proposal],
  cards: [],
  suggestions: [],
  usedAi: false,
  toolsUsed: [],
};
function fixture() {
  const data: Record<string, Row[]> = {
    agent_turns: [],
    agent_actions: [],
    entries: [],
  };
  const scopes: unknown[][] = [];
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let limit = Infinity;
    const orders: { field: string; asc: boolean }[] = [];
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = (field: string, value: unknown) => {
      scopes.push([table, field, value]);
      filters.push((r) => r[field] === value);
      return q;
    };
    q.gte = (field: string, value: string) => { filters.push((r) => String(r[field]) >= value); return q; };
    q.like = (field: string, value: string) => {
      filters.push((r) => String(r[field]).startsWith(value.replace(/%$/, "")));
      return q;
    };
    q.in = (field: string, values: unknown[]) => {
      filters.push((r) => values.includes(r[field]));
      return q;
    };
    q.not = (field: string) => {
      filters.push((r) => r[field] != null);
      return q;
    };
    q.order = (field: string, opts: { ascending: boolean }) => {
      orders.push({ field, asc: opts.ascending });
      return q;
    };
    q.limit = (n: number) => {
      limit = n;
      return q;
    };
    q.or = (expr: string) => {
      const at = expr.match(/^created_at.lt.([^,]+)/)![1],
        id = expr.match(/id.lt.([^)]*)/)![1];
      filters.push(
        (r) =>
          String(r.created_at) < at ||
          (r.created_at === at && String(r.id) < id),
      );
      return q;
    };
    q.upsert = (rows: Row[]) => {
      for (const row of rows)
        if (
          !data[table].some(
            (r) =>
              r.id === row.id &&
              r.shop_id === row.shop_id &&
              r.user_id === row.user_id,
          )
        )
          data[table].push({ ...row, created_at: "2026-12-03T03:00:00Z" });
      return Promise.resolve({ data: null, error: null });
    };
    q.then = (
      resolve: (value: unknown) => unknown,
      reject: (reason: unknown) => unknown,
    ) =>
      Promise.resolve({
        data: data[table]
          .filter((r) => filters.every((f) => f(r)))
          .sort((a, b) => {
            for (const o of orders) {
              const diff = String(a[o.field]).localeCompare(String(b[o.field]));
              if (diff) return o.asc ? diff : -diff;
            }
            return 0;
          })
          .slice(0, limit),
        error: null,
      }).then(resolve, reject);
    return q;
  };
  const ctx = {
    shop: { id: "mine" },
    userId: "owner",
    role: "owner",
    supabase: { from },
  } as unknown as ShopContext;
  auth.requireShop.mockResolvedValue(ctx);
  return { ctx, data, scopes };
}
beforeEach(() => vi.clearAllMocks());
it("requires authentication for both history methods", async () => {
  auth.requireShop.mockRejectedValue(new HttpError(401));
  expect(
    (await GET(new Request("http://localhost/api/ai/history"))).status,
  ).toBe(401);
  expect(
    (
      await POST(
        new Request("http://localhost/api/ai/history", {
          method: "POST",
          body: "{}",
        }),
      )
    ).status,
  ).toBe(401);
});
it("pages by shop AND user, returns chronological turns and validates cursor/limit", async () => {
  const f = fixture();
  for (let i = 1; i <= 4; i++)
    f.data.agent_turns.push({
      id: `t${i}`,
      shop_id: "mine",
      user_id: "owner",
      turn: { id: `t${i}`, role: "user", text: `Hỏi ${i}`, source: "text" },
      created_at: `2026-12-0${i}T03:00:00Z`,
    });
  f.data.agent_turns.push(
    {
      id: "secret",
      shop_id: "elsewhere",
      user_id: "owner",
      turn: {},
      created_at: "2099-01-01",
    },
    {
      id: "other-user",
      shop_id: "mine",
      user_id: "someone-else",
      turn: {},
      created_at: "2099-01-01",
    },
  );
  const first = await (
    await GET(new Request("http://localhost/api/ai/history?limit=2"))
  ).json();
  expect(first.turns.map((t: { id: string }) => t.id)).toEqual(["t3", "t4"]);
  const second = await (
    await GET(
      new Request(
        `http://localhost/api/ai/history?limit=2&before=${first.nextCursor}`,
      ),
    )
  ).json();
  expect(second.turns.map((t: { id: string }) => t.id)).toEqual(["t1", "t2"]);
  expect(
    (await GET(new Request("http://localhost/api/ai/history?limit=51"))).status,
  ).toBe(400);
  expect(
    (await GET(new Request("http://localhost/api/ai/history?before=bad")))
      .status,
  ).toBe(400);
  expect(f.scopes).toContainEqual(["agent_turns", "user_id", "owner"]);
});
it("append retries are idempotent, keep tenant IDs server-owned and reject OCR drafts", async () => {
  const f = fixture();
  f.data.agent_actions.push({
    id: aid,
    shop_id: "mine",
    user_id: "owner",
    proposal,
    expires_at: proposal.expiresAt,
  });
  const turn = {
    id: "assistant-one",
    role: "assistant",
    response: {
      ...reply,
      actions: [{ ...proposal, entry: { ...proposal.entry, amount: 999999 } }],
    },
  };
  const post = (t: unknown) =>
    POST(
      new Request("http://localhost/api/ai/history", {
        method: "POST",
        body: JSON.stringify({ turns: [t] }),
      }),
    );
  expect((await post(turn)).status).toBe(200);
  await post(turn);
  expect(f.data.agent_turns).toHaveLength(1);
  expect(f.data.agent_turns[0].shop_id).toBe("mine");
  expect(f.data.agent_turns[0].turn).toMatchObject({
    response: { actions: [{ entry: { amount: 50000 } }] },
  });
  expect(
    (
      await post({
        ...turn,
        id: "draft",
        response: { ...reply, actions: [{ ...proposal, draft: true }] },
      })
    ).status,
  ).toBe(400);
  expect((await post({ ...turn, shop_id: "other" })).status).toBe(400);
});
it("hydrates confirmed, undone, expired and unknown/foreign actions from server truth", async () => {
  const f = fixture();
  f.data.agent_turns.push({
    id: "a",
    shop_id: "mine",
    user_id: "owner",
    created_at: "2026-12-03T03:00:00Z",
    turn: { id: "a", role: "assistant", response: reply },
  });
  f.data.agent_actions.push({
    id: aid,
    shop_id: "mine",
    user_id: "owner",
    proposal,
    result: {
      summary: "Đã ghi",
      entry: {
        id: eid,
        customer_id: eid,
        kind: "credit",
        amount: 50000,
        occurred_at: "2026-12-03T03:00:00Z",
        source: "manual",
      },
    },
    expires_at: proposal.expiresAt,
  });
  let result = await (
    await GET(new Request("http://localhost/api/ai/history"))
  ).json();
  expect(result.actions[aid].status).toBe("done");
  f.data.entries.push({ id: eid, shop_id: "mine", voided_at: "2026-12-03" });
  result = await (
    await GET(new Request("http://localhost/api/ai/history"))
  ).json();
  expect(result.actions[aid].status).toBe("cancelled");
  f.data.agent_actions[0].result = null;
  f.data.agent_actions[0].expires_at = "2020-01-01";
  result = await (
    await GET(new Request("http://localhost/api/ai/history"))
  ).json();
  expect(result.actions[aid].status).toBe("expired");
  f.data.agent_actions[0].user_id = "other";
  result = await (
    await GET(new Request("http://localhost/api/ai/history"))
  ).json();
  expect(result.actions[aid].status).toBe("unavailable");
});

it("rejects an old device queue after the active account/shop changes", async () => {
  const f = fixture();
  const r = await POST(
    new Request("http://localhost/api/ai/history", {
      method: "POST",
      body: JSON.stringify({
        scope: { shopId: "old-shop", userId: "old-user" },
        turns: [
          { id: "old", role: "user", text: "Tin riêng cũ", source: "text" },
        ],
      }),
    }),
  );
  expect(r.status).toBe(409);
  expect(f.data.agent_turns).toEqual([]);
  expect(
    (
      await GET(
        new Request("http://localhost/api/ai/history?userId=someone-else"),
      )
    ).status,
  ).toBe(409);
});

it("acknowledges database timestamps, ignores device clock skew and keeps retry timestamps immutable", async () => {
  const f = fixture();
  const post = () => POST(new Request("http://localhost/api/ai/history", { method: "POST", body: JSON.stringify({ turns: [
    { id: "clock-skew", role: "user", source: "text", text: "Đồng hồ sai", createdAt: "2099-01-01T00:00:00Z", conversationId: "reset-session" },
  ] }) }));
  const first = await (await post()).json(), retry = await (await post()).json();
  expect(first.turns[0].createdAt).toBe("2026-12-03T03:00:00Z");
  expect(retry).toEqual(first);
  expect(f.data.agent_turns).toHaveLength(1);
  const history = await (await GET(new Request("http://localhost/api/ai/history"))).json();
  expect(history.turns[0].createdAt).toBe(first.turns[0].createdAt);
});

it("returns reset metadata beyond the latest 50 rows and never exposes marker/blank/stale conversations to older clients", async () => {
  const f = fixture();
  const row = (id: string, at: string, turn: object) => ({ id, shop_id: "mine", user_id: "owner", created_at: at, turn: { id, ...turn } });
  f.data.agent_turns.push(row("old", "2026-12-01T00:00:00Z", { role: "user", source: "text", text: "Cũ" }),
    row("reset-current", "2026-12-02T00:00:00Z", { role: "assistant", response: { ...reply, reply: "", actions: [] } }));
  f.data.agent_turns.push(row("current-same-microsecond", "2026-12-02T00:00:00Z", { role: "user", source: "text", text: "Mới cùng mốc", conversationId: "reset-current" }));
  for (let i = 0; i < 60; i++) f.data.agent_turns.push(row(`current-${i}`, `2026-12-03T00:00:00.${String(i).padStart(3,"0")}Z`, { role: "user", source: "text", text: `Mới ${i}`, conversationId: "reset-current" }));
  f.data.agent_turns.push(row("late-obsolete", "2026-12-04T00:00:00Z", { role: "user", source: "text", text: "Cũ đến muộn", conversationId: "reset-obsolete" }),
    row("blank", "2026-12-04T00:00:01Z", { role: "assistant", response: { ...reply, reply: " ", actions: [] } }));
  const result = await (await GET(new Request("http://localhost/api/ai/history"))).json();
  expect(result.reset).toEqual({ id: "reset-current", createdAt: "2026-12-02T00:00:00Z" });
  expect(result.turns.every((t: { id: string }) => t.id.startsWith("current-"))).toBe(true);
  expect(result.nextCursor).toBeTruthy();
  const all = await (await GET(new Request(`http://localhost/api/ai/history?before=${result.nextCursor}`))).json();
  expect(all.turns.every((t: { id: string }) => t.id.startsWith("current-"))).toBe(true);
  expect(all.turns.some((t: { id: string }) => t.id === "current-same-microsecond")).toBe(true);
});
