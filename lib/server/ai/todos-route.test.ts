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
async function finishBackground() {
  await vi.advanceTimersByTimeAsync(0);
}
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
  "summary omitted totals",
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
    if (problem === "summary omitted totals") v.summary = "Xem lại sổ hôm nay.";
    if (problem === "summary money") v.summary = "Cần thu 2đ.";
    if (problem === "long title") v.items[0].title = "Nhắc ".repeat(20);
    if (problem === "forbidden word") v.items[0].title = "Nhắc trả nợ";
    if (problem === "spelled amount")
      v.items[1].reason = "Đã thu 5.000đ và chín triệu đồng.";
  });
  await read();
  await finishBackground();
  expect((await read()).usedAi).toBe(false);
});
it("caches concurrent requests, scopes shops and days, and respects refresh cooldown", async () => {
  const results = await Promise.all([read(), read(), read(true)]);
  expect(results.every((r) => !r.usedAi)).toBe(true);
  expect(fake.ai).toHaveBeenCalledTimes(1);
  expect(fake.create).not.toHaveBeenCalled();
  await finishBackground();
  expect((await read()).usedAi).toBe(true);
  expect((await read(true)).usedAi).toBe(true);
  expect(fake.create).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60000);
  expect((await read(true)).usedAi).toBe(true);
  await finishBackground();
  expect(fake.create).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60000);
  expect((await read()).usedAi).toBe(false); // midnight in Vietnam
  await finishBackground();
  fake.auth.mockResolvedValue({ shop: { id: "another-shop" } });
  expect((await read()).usedAi).toBe(false);
});
it("an older background response cannot replace the changed ledger", async () => {
  await read();
  input.pendingCount = 0;
  const fresh = await read();
  expect(fresh.items.map((t) => t.kind)).toEqual(["review"]);
  await finishBackground();
  expect((await read()).usedAi).toBe(false);
  vi.advanceTimersByTime(60000);
  expect((await read()).usedAi).toBe(false);
  await finishBackground();
  expect(await read()).toMatchObject({
    usedAi: true,
    items: [{ kind: "review" }],
  });
});

it("serves the cold request and subsequent reads while the model takes 30 seconds", async () => {
  fake.create.mockImplementation(async ({ input }) => {
    await new Promise((resolve) => setTimeout(resolve, 30_000));
    return { output_text: input };
  });
  expect((await read()).usedAi).toBe(false);
  await vi.advanceTimersByTimeAsync(29_999);
  expect(fake.create).toHaveBeenCalledTimes(1);
  expect((await read()).usedAi).toBe(false);
  expect((await read(true)).usedAi).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect((await read()).usedAi).toBe(true);
  expect(fake.create).toHaveBeenCalledTimes(1);
});

it("?web=1: không có việc 'Nhắc' cả bản quy tắc lẫn bản AI viết lại", async () => {
  input.events = [1, 2, 3, 4, 5].map((n) => ({
    kind: "collect" as const,
    id: "c" + n,
    partyId: String(n),
    partyName: "Tiệm " + n,
    amount: 100 * n,
    date: "2026-11-2" + n,
    status: "overdue" as const,
  }));
  input.customers = input.events.map((e) => ({
    id: e.partyId,
    name: e.partyName,
    balance: e.amount,
    risk: { level: "low" as const },
  })) as TodoInput["customers"];
  // Model cố viết lại thành "Nhắc …": bản web phải giữ bản quy tắc.
  output((v) => {
    v.items[0].title = "Nhắc " + v.items[0].title;
  });
  const web = async () => {
    const res = await GET(new Request("http://localhost/api/ai/todos?web=1"));
    return (await res.json()) as TodoResponse;
  };
  const first = await web();
  expect(first.items.map((t) => t.title).join("|")).not.toMatch(/nhắc/i);
  expect(first.summary).not.toMatch(/nhắc/i);
  await finishBackground();
  const after = await web();
  expect(after.items.map((t) => t.title).join("|")).not.toMatch(/nhắc/i);
  // App iPhone (không có ?web=1) vẫn giữ việc Nhắc như cũ.
  const app = await read();
  expect(app.items.some((t) => /^Nhắc /.test(t.title))).toBe(true);
});
