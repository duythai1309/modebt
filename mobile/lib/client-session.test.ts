import { expect, it, vi } from "vitest";
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("./session", () => ({ token: async () => "anon-token" }));
vi.mock("./mock", () => ({ mock: {} }));
import { createApi } from "./api";

it("omits the Bearer header when the token source says to share the web cookie session", async () => {
  const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
  const api = createApi(
    "https://tomorrow.io.vn",
    async () => "",
    fetcher as unknown as typeof fetch,
  );
  await api.getShop();
  const init = (fetcher.mock.calls[0] as unknown[])[1] as RequestInit;
  expect(
    (init.headers as Record<string, string>).Authorization,
  ).toBeUndefined();
});
it("still sends Bearer for the anonymous /ai session", async () => {
  const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
  const api = createApi(
    "https://tomorrow.io.vn",
    async () => "anon-token",
    fetcher as unknown as typeof fetch,
  );
  await api.getShop();
  const init = (fetcher.mock.calls[0] as unknown[])[1] as RequestInit;
  expect((init.headers as Record<string, string>).Authorization).toBe(
    "Bearer anon-token",
  );
});
