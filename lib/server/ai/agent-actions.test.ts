import { randomUUID } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import type { ProposedAction } from "@/lib/contracts";
import { confirmAction, cancelAction } from "./agent-actions";
import type { ShopContext } from "../store";
import { HttpError } from "../http";
const fake = vi.hoisted(() => ({ ledger: vi.fn(), auth: vi.fn() }));
vi.mock("../store", async (original) => ({
  ...(await original<typeof import("../store")>()),
  customerLedger: fake.ledger,
}));
vi.mock("../auth", () => ({ requireShop: fake.auth }));
import { POST as undo } from "@/app/api/entries/[id]/void/route";
import { POST as confirm } from "@/app/api/ai/agent/actions/[id]/confirm/route";
import { POST as agent } from "@/app/api/ai/agent/route";
import { POST as cancel } from "@/app/api/ai/agent/actions/[id]/cancel/route";
const id = randomUUID(),
  pid = randomUUID(),
  eid = randomUUID();
const proposal: ProposedAction = {
  id,
  kind: "entry",
  title: "Ghi bán chịu",
  lines: [],
  entry: {
    kind: "credit",
    role: "customer",
    partyId: pid,
    partyName: "Quán Lan",
    amount: 50000,
    note: null,
    dueDate: null,
  },
  warnings: [],
  candidates: [],
  expiresAt: new Date(Date.now() + 9e5).toISOString(),
};
type RecordRow = Record<string, unknown>;
function fixture() {
  const stored: RecordRow = {
    id,
    shop_id: "mine",
    user_id: "u",
    source: "voice",
    proposal,
    expires_at: proposal.expiresAt,
    result: null,
    cancelled_at: null,
  };
  let entry: RecordRow | null = null;
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "void_entry")
      return {
        data: {
          voided: {
            ...entry,
            voided_at: new Date().toISOString(),
            void_reason: args.reason,
          },
          replacement: null,
        },
        error: null,
      };
    const cmd = args.cmd as {
      entry: RecordRow;
      promise?: RecordRow;
      summary: string;
    };
    entry = { ...cmd.entry, id: eid };
    stored.result = {
      entry,
      summary: cmd.summary,
      ...(cmd.promise && {
        promise: { ...cmd.promise, id: eid, status: "open" },
      }),
    };
    return { data: stored.result, error: null };
  });
  const from = (table: string) => {
    const row = table === "entries" ? entry : stored;
    let found = true,
      patch: RecordRow | undefined;
    const q = {
      eq: (k: string, v: unknown) => {
        found = found && row?.[k] === v;
        return q;
      },
      is: (k: string, v: unknown) => {
        found = found && (row?.[k] ?? null) === v;
        return q;
      },
      select: () => q,
      update: (v: RecordRow) => {
        patch = v;
        return q;
      },
      maybeSingle: async () => {
        if (patch && found && row) Object.assign(row, patch);
        return { data: found ? row : null, error: null };
      },
    };
    return q;
  };
  const ctx = {
    role: "editor",
    shop: { id: "mine" },
    userId: "u",
    supabase: { from, rpc },
  } as unknown as ShopContext;
  return { ctx, rpc, stored };
}
beforeEach(() => {
  vi.clearAllMocks();
  fake.ledger.mockResolvedValue({
    customer: { id: pid, name: "Quán Lan", role: "customer", balance: 1 },
  });
});
it("authenticates agent, confirm and cancel before reading any body", async () => {
  fake.auth.mockRejectedValue(new HttpError(401));
  const r = new Request("http://test/");
  const params = { params: Promise.resolve({ id }) };
  for (const res of [
    await agent(r),
    await confirm(r, params),
    await cancel(r, params),
  ])
    expect(res.status).toBe(401);
});
it("rejects wrong shop, different user, viewer, expired and cancelled actions", async () => {
  const { ctx, rpc, stored } = fixture();
  await expect(
    confirmAction({ ...ctx, role: "viewer" }, id, {}),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    confirmAction({ ...ctx, userId: "other" }, id, {}),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    confirmAction({ ...ctx, shop: { ...ctx.shop, id: "other" } }, id, {}),
  ).rejects.toMatchObject({ status: 404 });
  stored.expires_at = "2000-01-01";
  await expect(confirmAction(ctx, id, {})).rejects.toMatchObject({
    status: 410,
  });
  stored.expires_at = proposal.expiresAt;
  await cancelAction(ctx, id);
  await expect(confirmAction(ctx, id, {})).rejects.toMatchObject({
    status: 410,
  });
  expect(rpc).not.toHaveBeenCalled();
});
it("validates edits and candidate before writing", async () => {
  const { ctx, rpc, stored } = fixture();
  stored.proposal = {
    ...proposal,
    entry: { ...proposal.entry, partyId: null },
    candidates: [{ partyId: pid }],
  };
  await expect(confirmAction(ctx, id, {})).rejects.toMatchObject({
    status: 400,
  });
  await expect(
    confirmAction(ctx, id, { partyId: randomUUID() }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    confirmAction(ctx, id, { partyId: pid, amount: 0 }),
  ).rejects.toThrow();
  await expect(
    confirmAction(ctx, id, { partyId: pid, dueDate: "2026-02-30" }),
  ).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
});
it("confirms edited credit and promise together, replays exact result, and supports ordinary void undo", async () => {
  const { ctx, rpc } = fixture();
  fake.auth.mockResolvedValue(ctx);
  const result = await confirmAction(ctx, id, {
    amount: 60000,
    dueDate: "2026-12-04",
  });
  expect(result).toMatchObject({
    entry: { amount: 60000, source: "voice", dueDate: null },
    promise: { amount: 60000, dueDate: "2026-12-04" },
    undo: { entryId: eid },
  });
  expect(await confirmAction(ctx, id, {})).toEqual(result);
  expect(rpc).toHaveBeenCalledTimes(1);
  const res = await undo(
    new Request("http://test", {
      method: "POST",
      body: JSON.stringify({ reason: "Hoàn tác" }),
    }),
    { params: Promise.resolve({ id: eid }) },
  );
  expect(await res.json()).toMatchObject({
    voided: { id: eid, voidReason: "Hoàn tác" },
  });
});

it("sends new party, credit and promise in a single atomic confirmation", async () => {
  const { ctx, rpc, stored } = fixture();
  stored.proposal = {
    ...proposal,
    entry: {
      ...proposal.entry,
      partyId: null,
      partyName: "Anh Tuấn",
      dueDate: "2026-12-04",
    },
  };
  await confirmAction(ctx, id, { createParty: true });
  const command = rpc.mock.calls[0][1].cmd as {
    party: RecordRow;
    entry: RecordRow;
    promise: RecordRow;
  };
  expect(command.party).toMatchObject({
    name: "Anh Tuấn",
    role: "customer",
    shop_id: "mine",
  });
  expect(command.entry).toMatchObject({
    customer_id: command.party.id,
    amount: 50000,
  });
  expect(command.promise).toMatchObject({
    customer_id: command.party.id,
    due_date: "2026-12-04",
  });
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(fake.ledger).not.toHaveBeenCalled();
});
it("records a typed (text) command as an ordinary manual entry", async () => {
  const { ctx, rpc, stored } = fixture();
  stored.source = "text";
  fake.auth.mockResolvedValue(ctx);
  await confirmAction(ctx, id, {});
  const cmd = rpc.mock.calls[0][1].cmd as { entry: { source: string } };
  expect(cmd.entry.source).toBe("manual");
});
it("replays a completed book import with its entry IDs", async () => {
  const { ctx, rpc, stored } = fixture();
  stored.proposal = {
    ...proposal,
    kind: "import",
    entry: undefined,
    import: {
      lines: [
        {
          partyName: "Anh Tuấn",
          role: "customer",
          kind: "credit",
          amount: 50000,
          items: [],
        },
      ],
    },
  };
  stored.result = {
    summary: "Đã nhập sổ.",
    import: { createdEntries: 1, createdParties: 1, entryIds: [eid] },
  };
  expect(await confirmAction(ctx, id, {})).toMatchObject({
    kind: "import",
    import: { entryIds: [eid] },
  });
  expect(rpc).not.toHaveBeenCalled();
});
it("confirms a book import in the existing transactional import path", async () => {
  const { ctx, rpc, stored } = fixture();
  stored.proposal = {
    ...proposal,
    kind: "import",
    entry: undefined,
    import: {
      lines: [
        {
          partyName: "Anh Tuấn",
          role: "customer",
          kind: "credit",
          amount: 50000,
          items: [],
        },
      ],
    },
  };
  rpc.mockResolvedValueOnce({
    data: {
      summary: "Đã nhập sổ.",
      import: { createdEntries: 1, createdParties: 1, entryIds: [eid] },
    },
    error: null,
  } as never);
  expect(await confirmAction(ctx, id, {})).toMatchObject({
    kind: "import",
    import: { createdEntries: 1, entryIds: [eid] },
  });
  expect(rpc).toHaveBeenCalledWith(
    "confirm_agent_action",
    expect.objectContaining({
      cmd: expect.objectContaining({
        kind: "import",
        import: [
          expect.objectContaining({
            partyName: "Anh Tuấn",
            nameSearch: "tuan anh tuan",
            amount: 50000,
          }),
        ],
      }),
    }),
  );
});

it("never confirms a draft (Round 15 progressive OCR) action, by id or by stored flag", async () => {
  const { ctx, rpc, stored } = fixture();
  stored.proposal = { ...proposal, draft: true };
  await expect(confirmAction(ctx, id, {})).rejects.toMatchObject({
    status: 409,
  });
  expect(rpc).not.toHaveBeenCalled();
  fake.auth.mockResolvedValue(ctx);
  const res = await confirm(
    new Request("http://test/", { method: "POST", body: "{}" }),
    { params: Promise.resolve({ id: "draft-0" }) },
  );
  expect(res.status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});
