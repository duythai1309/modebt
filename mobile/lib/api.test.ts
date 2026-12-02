import { describe, it, expect, vi } from "vitest";
import { createApi, ApiError } from "./api";
describe("bearer API transport", () => {
  it("gets a fresh token per request and encodes filters", async () => {
    const fetcher = vi
      .fn()
      .mockImplementation(() => Promise.resolve(new Response("[]")));
    const token = vi
      .fn()
      .mockResolvedValueOnce("one")
      .mockResolvedValueOnce("two");
    const api = createApi("https://example.test/", token, fetcher);
    await api.listCustomers({
      role: "supplier",
      sort: "due",
      q: "Gạo Đồng Xanh",
    });
    await api.getShop();
    expect(fetcher.mock.calls[0][0]).toContain(
      "role=supplier&sort=due&q=G%E1%BA%A1o",
    );
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer one");
    expect(fetcher.mock.calls[1][1].headers.Authorization).toBe("Bearer two");
  });
  it("sends multipart audio without setting the boundary manually", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response('{"text":"Xin chào"}'));
    const api = createApi("https://example.test", async () => "token", fetcher);
    const form = new FormData();
    form.append(
      "audio",
      new Blob(["audio"], { type: "audio/mp4" }),
      "ghi-am.m4a",
    );
    expect(await api.transcribe(form)).toEqual({ text: "Xin chào" });
    const request = fetcher.mock.calls[0][1];
    expect(request.body).toBe(form);
    expect(request.headers["Content-Type"]).toBeUndefined();
  });
  it("keeps server error status and Vietnamese message", async () => {
    const api = createApi(
      "https://example.test",
      async () => "bad",
      vi
        .fn()
        .mockResolvedValue(
          new Response('{"error":"Phiên đã hết hạn"}', { status: 401 }),
        ),
    );
    await expect(api.getShop()).rejects.toMatchObject({
      status: 401,
      message: "Phiên đã hết hạn",
    });
  });
  it("handles non-JSON errors, network failure and timeout without exposing bodies", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("<html>oops</html>", { status: 503 }))
      .mockRejectedValueOnce(new TypeError("secret internals"))
      .mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));
    const api = createApi("https://example.test", async () => "token", fetcher);
    await expect(api.getShop()).rejects.toBeInstanceOf(ApiError);
    await expect(api.getShop()).rejects.toThrow("Kiểm tra mạng");
    await expect(api.getShop()).rejects.toThrow("Kết nối quá lâu");
  });
});

it("round 3 sends scan multipart, import, cash and membership with bearer and contract methods", async () => {
  const f = vi
    .fn()
    .mockImplementation(() => Promise.resolve(new Response("{}")));
  const a = createApi("https://example.test", async () => "mobile-token", f);
  const form = new FormData();
  form.append("image", new Blob(["image"], { type: "image/jpeg" }), "page.jpg");
  await a.scan(form, "book");
  expect(form.get("kind")).toBe("book");
  expect(f.mock.calls[0][1].headers).toEqual({
    Authorization: "Bearer mobile-token",
  });
  await a.updateCash({ cash: 1800000, bank: 2400000 });
  expect(f.mock.calls[1][0]).toBe("https://example.test/api/cash");
  expect(f.mock.calls[1][1].method).toBe("PUT");
  await a.confirmIncoming("bank-row", { customerId: null });
  expect(f.mock.calls[2][0]).toBe(
    "https://example.test/api/incoming/bank-row/confirm",
  );
  expect(f.mock.calls[2][1].body).toBe('{"customerId":null}');
  await a.joinShop({ code: "123456" });
  expect(f.mock.calls[3][0]).toBe("https://example.test/api/members/join");
  await a.removeMember("viewer");
  expect(f.mock.calls[4][1].method).toBe("DELETE");
});

it("posts chat history with bearer and accepts cancellation from a new conversation", async () => {
  let signal: AbortSignal | undefined;
  const f = vi.fn().mockImplementation((_url, init) => {
    signal = init.signal;
    return Promise.resolve(
      new Response(
        '{"answer":"Mình trả lời","links":[],"suggestions":[],"usedAi":false,"askBuy":null}',
      ),
    );
  });
  const a = createApi("https://example.test", async () => "chat-token", f);
  const abort = new AbortController();
  await a.chat(
    { messages: [{ role: "user", content: "Khách nào?" }] },
    abort.signal,
  );
  expect(f.mock.calls[0][0]).toBe("https://example.test/api/ai/chat");
  expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer chat-token");
  expect(JSON.parse(f.mock.calls[0][1].body).messages.at(-1).role).toBe("user");
  expect(signal).toBeDefined();
  const already = new AbortController();
  already.abort();
  await a.chat(
    { messages: [{ role: "user", content: "Hỏi tiếp" }] },
    already.signal,
  );
  expect(f.mock.calls[1][1].signal.aborted).toBe(true);
});
it("gets finance offers with fresh bearer and no fabricated query context", async () => {
  const f = vi.fn().mockResolvedValue(new Response("[]"));
  const a = createApi("https://example.test", async () => "offers-token", f);
  expect(await a.getOffers()).toEqual([]);
  expect(f.mock.calls[0][0]).toBe("https://example.test/api/offers");
  expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer offers-token");
  expect(f.mock.calls[0][1].method).toBe("GET");
});
it("calendar sends bounded ISO range with bearer", async () => {
  const f = vi.fn().mockResolvedValue(new Response("{}"));
  const a = createApi("https://example.test", async () => "token", f);
  await a.getCalendar("2026-12-01", "2026-12-31");
  expect(f.mock.calls[0][0]).toBe(
    "https://example.test/api/calendar?from=2026-12-01&to=2026-12-31",
  );
  expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer token");
});
it("todo endpoint supports refresh and uses bearer; promise action posts contract fields", async () => {
  const f = vi
    .fn()
    .mockImplementation(() => Promise.resolve(new Response("{}")));
  const a = createApi("https://example.test", async () => "todo-token", f);
  await a.getTodos();
  await a.getTodos(true);
  expect(f.mock.calls[0][0]).toBe("https://example.test/api/ai/todos");
  expect(f.mock.calls[1][0]).toBe(
    "https://example.test/api/ai/todos?refresh=1",
  );
  expect(f.mock.calls[1][1].headers.Authorization).toBe("Bearer todo-token");
  await a.createPromise({
    customerId: "party",
    amount: 100000,
    dueDate: "2026-12-03",
  });
  expect(f.mock.calls[2][0]).toBe("https://example.test/api/promises");
});
it("agent endpoints send bearer, JSON edits and encoded action identifiers", async () => {
  const f = vi
    .fn()
    .mockImplementation(() => Promise.resolve(new Response("{}")));
  const a = createApi("https://example.test", async () => "agent-token", f);
  await a.agent({
    messages: [{ role: "user", text: "Nhận tiền" }],
    source: "voice",
  });
  await a.confirmAction("id/with space", { amount: 50000, dueDate: null });
  await a.cancelAction("id/with space");
  expect(f.mock.calls[0][0]).toBe("https://example.test/api/ai/agent");
  expect(f.mock.calls[0][1].headers.Authorization).toBe("Bearer agent-token");
  expect(f.mock.calls[1][0]).toContain("id%2Fwith%20space/confirm");
  expect(JSON.parse(f.mock.calls[1][1].body)).toEqual({
    amount: 50000,
    dueDate: null,
  });
  expect(f.mock.calls[2][0]).toContain("/cancel");
});
it("agentImage sends multipart bearer with text/history and no JSON content-type", async () => {
  const response = {
    reply: "Bạn kiểm tra ảnh nhé.",
    cards: [],
    actions: [],
    toolsUsed: [],
    suggestions: [],
    usedAi: false,
  };
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify(response)));
  const api = createApi("https://example.test", async () => "token", fetcher),
    form = new FormData();
  form.append(
    "image",
    new Blob(["image"], { type: "image/jpeg" }),
    "chung-tu.jpg",
  );
  form.append("text", "Đọc ảnh");
  expect(await api.agentImage(form)).toEqual(response);
  expect(fetcher).toHaveBeenCalledWith(
    "https://example.test/api/ai/agent/image",
    expect.objectContaining({
      body: form,
      headers: { Authorization: "Bearer token" },
    }),
  );
});

it("B3 rechecks session once after a GET 401, using the refreshed token",async()=>{
 const token=vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new");const fetcher=vi.fn().mockResolvedValueOnce(new Response("",{status:401})).mockResolvedValueOnce(Response.json({id:"same-shop"}));const api=createApi("http://fake.test",token,fetcher);expect(await api.getShop()).toMatchObject({id:"same-shop"});expect(token).toHaveBeenLastCalledWith(true);expect(fetcher.mock.calls[1][1].headers.Authorization).toBe("Bearer new");
});
it("B3 never silently retries a write against a newly selected account",async()=>{
 const token=vi.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("different");const fetcher=vi.fn().mockResolvedValue(new Response('{"error":"Đăng nhập lại"}',{status:401}));const api=createApi("http://fake.test",token,fetcher);await expect(api.createCustomer({name:"Cô Lan"})).rejects.toMatchObject({status:401});expect(token).toHaveBeenLastCalledWith(true);expect(fetcher).toHaveBeenCalledTimes(1);
});
