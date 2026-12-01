import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/ai/todos/route";
import { HttpError } from "../http";
import type { TodoInput } from "@/lib/core/todos";
import type { TodoResponse } from "@/lib/contracts";

const fake = vi.hoisted(() => ({
  auth: vi.fn(),
  load: vi.fn(),
  ai: vi.fn(),
  create: vi.fn(),
}));
vi.mock("../auth", () => ({ requireShop: fake.auth }));
vi.mock("../todo-input", () => ({ loadTodoInput: fake.load }));
vi.mock("./client", () => ({ getAi: fake.ai }));
let shop = 0;
let input: TodoInput;
function request(refresh = false) {
  return GET(
    new Request(
      "http://localhost/api/ai/todos" + (refresh ? "?refresh=1" : ""),
    ),
  );
}
async function read(refresh = false): Promise<TodoResponse> {
  const res = await request(refresh);
  expect(res.status).toBe(200);
  return res.json();
}
function output(
  edit: (v: { summary: string; items: TodoResponse["items"] }) => void,
) {
  fake.create.mockImplementation(async ({ input }) => {
    const value = JSON.parse(input);
    edit(value);
    return { output_text: JSON.stringify(value) };
  });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T16:58:00Z"));
  vi.clearAllMocks();
  fake.auth.mockResolvedValue({ shop: { id: "test-" + ++shop } });
  input = {
    events: [],
    customers: [],
    openCustomerIds: [],
    cash: { total: 10, updatedAt: "2026-12-01" },
    weekly: { newCredit: 30000, collected: 5000 },
    pendingCount: 2,
  };
  fake.load.mockResolvedValue(input);
  fake.ai.mockReturnValue({
    client: { responses: { create: fake.create } },
    model: "test",
  });
  output(() => {});
});
afterEach(() => vi.useRealTimers());
it("requires the shared authenticated shop", async () => {
  fake.auth.mockRejectedValue(new HttpError(401));
  expect((await request()).status).toBe(401);
  expect(fake.load).not.toHaveBeenCalled();
});
it("returns rules without a configured model", async () => {
  fake.ai.mockReturnValue(null);
  expect(await read()).toMatchObject({
    usedAi: false,
    items: [{ kind: "reconcile" }, { kind: "review" }],
  });
  expect(fake.create).not.toHaveBeenCalled();
});
it.each([
  "wrong money",
  "other item's money",
  "unknown id",
  "duplicate",
  "omission",
  "summary money",
  "long title",
  "forbidden word",
  "spelled amount",
])("falls back on %s", async (problem) => {
  output((v) => {
    if (problem === "wrong money") v.items[1].reason = "Đã thu 30.001đ.";
    if (problem === "other item's money")
      v.items[0].reason = "Đối chiếu 30.000đ.";
    if (problem === "unknown id") v.items[0].id = "foreign";
    if (problem === "duplicate") v.items[1].id = v.items[0].id;
    if (problem === "omission") v.items.pop();
    if (problem === "summary money") v.summary = "Cần thu 2đ.";
    if (problem === "long title") v.items[0].title = "Nhắc ".repeat(20);
    if (problem === "forbidden word") v.items[0].title = "Nhắc trả nợ";
    if (problem === "spelled amount")
      v.items[1].reason = "Đã thu 5.000đ và chín triệu đồng.";
  });
  expect((await read()).usedAi).toBe(false);
});
it("caches concurrent requests, scopes shops and days, and respects refresh cooldown", async () => {
  const results = await Promise.all([read(), read(), read(true)]);
  expect(results.map((r) => r.usedAi)).toEqual([true, true, false]);
  expect(fake.create).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60000);
  expect((await read()).generatedAt).toBe(results[0].generatedAt);
  expect((await read(true)).generatedAt).not.toBe(results[0].generatedAt);
  expect(fake.create).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60000);
  expect((await read()).usedAi).toBe(true); // midnight in Vietnam
  expect(fake.create).toHaveBeenCalledTimes(3);
  fake.auth.mockResolvedValue({ shop: { id: "another-shop" } });
  await read();
  expect(fake.create).toHaveBeenCalledTimes(4);
});
it("recomputes rules immediately on ledger changes and retries AI after cooldown", async () => {
  await read();
  input.pendingCount = 0;
  const fresh = await read();
  expect(fresh.usedAi).toBe(false);
  expect(fresh.items.map((t) => t.kind)).toEqual(["review"]);
  vi.advanceTimersByTime(60000);
  expect((await read()).usedAi).toBe(true);
  expect(fake.create).toHaveBeenCalledTimes(2);
});
