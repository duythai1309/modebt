import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { planService, type PlanRecord } from "./agent-plans";
import type { ConfirmResult } from "@/lib/contracts";
function fixture() {
  const ids: string[] = [randomUUID(), randomUUID()],
    entries = ids.map(() => randomUUID());
  const rows = ids.map((id) => ({
    id,
    proposal: { id, plan_id: "p" },
    result: null,
  })) as unknown as PlanRecord[];
  const saved = new Map<string, ConfirmResult>();
  const fail = new Set<string>([ids[1]]);
  const confirm = vi.fn(async (id: string) => {
    if (fail.has(id)) throw new Error("failure");
    if (!saved.has(id)) {
      saved.set(id, {
        actionId: id,
        kind: "entry",
        summary: "Đã ghi",
        undo: { entryId: entries[ids.indexOf(id)] },
      });
      rows[ids.indexOf(id)].result = {};
    }
    return saved.get(id)!;
  });
  const voided = new Set<string>();
  const service = planService({
    read: async (id) => (id === "p" ? rows : []),
    confirm,
    void: async (id) => {
      voided.add(id);
    },
    writable: () => {},
  });
  return { ids, service, confirm, fail, voided, saved };
}
it("isolates failures, permits deselection, retries idempotently and undoes the whole confirmed batch", async () => {
  const f = fixture();
  const first = await f.service.confirm("p", { itemIds: f.ids });
  expect(first.results).toHaveLength(1);
  expect(first.failed).toHaveLength(1);
  f.fail.clear();
  await f.service.confirm("p", { itemIds: [f.ids[1]] });
  await f.service.confirm("p", { itemIds: f.ids });
  expect(f.saved.size).toBe(2);
  expect((await f.service.undo("p")).entryIds).toHaveLength(2);
  await f.service.undo("p");
  expect(f.voided.size).toBe(2);
});
it("rejects foreign plans/items, duplicate items and edits to unchecked rows", async () => {
  const f = fixture();
  await expect(
    f.service.confirm("other", { itemIds: f.ids }),
  ).rejects.toThrow();
  await expect(
    f.service.confirm("p", { itemIds: [randomUUID()] }),
  ).rejects.toThrow();
  await expect(
    f.service.confirm("p", { itemIds: [f.ids[0], f.ids[0]] }),
  ).rejects.toThrow();
  await expect(
    f.service.confirm("p", {
      itemIds: [f.ids[0]],
      edits: { [f.ids[1]]: { amount: 100 } },
    }),
  ).rejects.toThrow();
  expect(f.confirm).not.toHaveBeenCalled();
});
it("rejects viewer confirms and undo before touching storage", async () => {
  const read = vi.fn();
  const s = planService({
    read,
    confirm: vi.fn(),
    void: vi.fn(),
    writable: () => {
      throw new Error("viewer");
    },
  });
  await expect(s.confirm("p", {})).rejects.toThrow("viewer");
  await expect(s.undo("p")).rejects.toThrow("viewer");
  expect(read).not.toHaveBeenCalled();
});
