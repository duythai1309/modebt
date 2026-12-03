import { expect, it } from "vitest";
import { readAgentScope, rememberAgentScope } from "./agent-scope";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => { m.set(k, v); } };
};

it("remembers the last shop per account and never hands it to another account", async () => {
  const s = memory();
  await rememberAgentScope("account-a", { shop: "shop-1", userId: "account-a", role: "owner" }, s);
  expect(await readAgentScope("account-a", s)).toEqual({ shop: "shop-1", userId: "account-a", role: "owner" });
  expect(await readAgentScope("account-b", s)).toBeNull();
  expect(await readAgentScope("", s)).toBeNull();
});

it("ignores a damaged entry", async () => {
  const s = memory();
  await s.setItem("modebt:agent:scope:account-a", "{not json");
  expect(await readAgentScope("account-a", s)).toBeNull();
});
