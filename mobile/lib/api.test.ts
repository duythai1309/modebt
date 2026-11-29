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
