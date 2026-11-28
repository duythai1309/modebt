// Opt-in integration check. Creates two NEW anonymous users and keeps their data.
// SO_NO_RUN_LIVE_DEMO=1 node --env-file=.env.local scripts/test-demo-anonymous.mjs
import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
assert.equal(
  process.env.SO_NO_RUN_LIVE_DEMO,
  "1",
  "Live check requires explicit opt-in",
);
const base = "http://127.0.0.1:3102";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
assert.ok(url && key, "Missing public Supabase configuration");
async function anonymousSession() {
  const cookies = new Map();
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
      setAll: (values) => {
        for (const { name, value } of values) cookies.set(name, value);
      },
    },
  });
  const { data, error } = await client.auth.signInAnonymously();
  assert.equal(error?.code, undefined, "Anonymous sign-in failed");
  assert.equal(data.user?.is_anonymous, true);
  return {
    client,
    headers: { cookie: [...cookies].map(([n, v]) => `${n}=${v}`).join("; ") },
    userId: data.user.id,
  };
}
async function api(path, headers = {}, method = "GET") {
  return fetch(base + path, { method, headers, redirect: "manual" });
}
for (const path of ["/", "/reports"]) {
  const r = await api(path);
  assert.equal(r.status, 200, `Page ${path} must open without login`);
  assert.equal(r.headers.get("location"), null);
}
assert.equal((await api("/api/shop")).status, 401);
assert.equal((await api("/api/demo/seed", {}, "POST")).status, 401);
console.log("PASS public pages and 401 for unauthenticated APIs");
const owner = await anonymousSession();
const first = await api("/api/demo/seed", owner.headers, "POST");
assert.equal(first.status, 200, "First demo seed must succeed");
assert.deepEqual(await first.json(), { created: 10 });
const customersResponse = await api("/api/customers", owner.headers);
assert.equal(customersResponse.status, 200);
const customers = await customersResponse.json();
assert.equal(customers.length, 6);
const levels = {
  "Quán cơm Bình Dân": "medium",
  "Tiệm sửa xe 24h": "high",
  "Tiệm bánh Ngọt Ngào": "low",
  "Nhà sách Tri Thức": "low",
  "Quán cà phê Góc Phố": "high",
  "Văn phòng phẩm Sao Việt": "low",
};
for (const c of customers)
  assert.equal(c.risk.level, levels[c.name], `Risk for ${c.name}`);
assert.equal(customers.find((c) => c.name === "Nhà sách Tri Thức").balance, 0);
const shopResponse = await api("/api/shop", owner.headers);
const shop = await shopResponse.json();
assert.equal(shop.name, "Tạp hóa Phú Lộc");
assert.equal(shop.bankBin, "970422");
assert.equal(shop.bankAccount, "0123456789");
const second = await api("/api/demo/seed", owner.headers, "POST");
assert.equal(second.status, 409);
assert.deepEqual(await second.json(), { error: "Sổ đã có khách" });
const after = await (await api("/api/customers", owner.headers)).json();
assert.deepEqual(after, customers);
console.log("PASS anonymous demo seed, profiles, shop defaults and repeat 409");
const other = await anonymousSession();
const otherResponse = await api("/api/customers", other.headers);
assert.equal(otherResponse.status, 200);
assert.deepEqual(await otherResponse.json(), []);
const { data: foreign, error: readError } = await other.client
  .from("customers")
  .select("id")
  .eq("shop_id", shop.id);
assert.equal(readError, null);
assert.deepEqual(foreign, []);
console.log(
  "PASS second anonymous session cannot read the first shop (API and RLS)",
);
console.log(
  JSON.stringify({
    createdUserIds: [owner.userId, other.userId],
    demoShopId: shop.id,
    customers: customers.length,
    dataRetained: true,
  }),
);
