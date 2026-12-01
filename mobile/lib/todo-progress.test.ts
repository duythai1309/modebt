import { expect, it, vi } from "vitest";
import {
  TodoProgress,
  parseTodoMarks,
  todoProgressKey,
  todoLink,
} from "./todo-progress";
it("scopes storage by shop/day and validates malformed or unknown persisted states", () => {
  expect(todoProgressKey("shop-a", "2026-12-01")).not.toBe(
    todoProgressKey("shop-b", "2026-12-01"),
  );
  expect(todoProgressKey("shop-a", "2026-12-01")).not.toBe(
    todoProgressKey("shop-a", "2026-12-02"),
  );
  expect(parseTodoMarks('{"a":"done","b":"later","c":true}')).toEqual({
    a: "done",
    b: "later",
  });
  for (const raw of [null, "broken", "[]", "null"])
    expect(parseTodoMarks(raw)).toEqual({});
});
it("persists done/later across new instances and undo removes the mark", async () => {
  const memory = new Map<string, string>();
  const storage = {
    getItem: async (k: string) => memory.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      memory.set(k, v);
    },
  };
  const p = new TodoProgress(storage, "key");
  expect(p.mark("a", "done")).toBe(false);
  await p.load();
  p.mark("a", "done");
  p.mark("b", "later");
  await p.save();
  const again = new TodoProgress(storage, "key");
  await again.load();
  expect(again.getSnapshot().marks).toEqual({ a: "done", b: "later" });
  again.mark("a", null);
  await again.save();
  expect(JSON.parse(memory.get("key")!)).toEqual({ b: "later" });
});
it("serialized writes preserve rapid actions; failure is recoverable", async () => {
  const storage = {
    getItem: vi.fn().mockResolvedValue(null),
    setItem: vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(undefined),
  };
  const p = new TodoProgress(storage, "key");
  await p.load();
  p.mark("a", "done");
  await p.save();
  p.mark("b", "later");
  await p.save();
  expect(JSON.parse(storage.setItem.mock.calls.at(-1)![1])).toEqual({
    a: "done",
    b: "later",
  });
  expect(p.getSnapshot().error).toBe("");
});
it("ignores a late hydrate after unmount and supports retrying a storage read failure", async () => {
  let finish!: (v: string) => void;
  const storage = {
    getItem: vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            finish = r;
          }),
      )
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(null),
    setItem: vi.fn(),
  };
  const p = new TodoProgress(storage, "key");
  const loading = p.load();
  p.cancel();
  finish('{"old":"done"}');
  await loading;
  expect(p.getSnapshot().marks).toEqual({});
  await p.load();
  expect(p.getSnapshot().error).not.toBe("");
  await p.load();
  expect(p.getSnapshot().ready).toBe(true);
});
it("maps known web actions to native screens, rejecting unknown or external paths", () => {
  expect(todoLink("/reports#dong-tien")).toBe("/drawer");
  expect(todoLink("/so#incoming")).toBe("/incoming");
  for (const path of [
    "https://evil.test",
    "//evil.test",
    "javascript:bad",
    "/unknown",
    "__proto__",
    "constructor",
  ])
    expect(todoLink(path)).toBeNull();
});
