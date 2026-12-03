import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import type { HistoryTurn, HistoryActionState } from "../shared/contracts";

const input = (p: Page) => p.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" });
const users = (p: Page) => p.getByTestId("ai-conversation").getByTestId("ai-user-turn");
async function focus(p: Page) {
  await p.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("online"));
  });
}
async function ask(p: Page, text: string) {
  await input(p).fill(text); await input(p).press("Enter");
  await expect(p.getByTestId("ai-thinking")).toHaveCount(0, { timeout: 10000 });
  await expect(p.getByTestId("ai-reply").last()).toBeVisible();
}
async function world(browser: Browser) {
  const scopes = new Map<string, { turns: Map<string, HistoryTurn>; actions: Record<string, HistoryActionState> }>();
  let clock = Date.parse("2026-12-03T08:00:00Z");
  let confirmations = 0;
  const contexts: BrowserContext[] = [];
  const devices = [];
  const namespace = `sync-${Date.now()}-${Math.random()}`;
  for (const width of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, baseURL: `http://127.0.0.1:${process.env.AI_TEST_PORT ?? 8095}` });
    contexts.push(ctx);
    await ctx.addInitScript((scope) => localStorage.setItem("modebt:mock-history-test-scope", scope), namespace);
    await ctx.route("**/*", route => ["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
    const state = { offline: false, hold: undefined as undefined | Promise<void>, gets: 0 };
    await ctx.route("**/__mock/**", async route => {
      if (state.offline) return route.abort();
      const url = new URL(route.request().url()), key = url.searchParams.get("scope")!;
      if (!scopes.has(key)) scopes.set(key, { turns: new Map(), actions: {} });
      const server = scopes.get(key)!;
      if (url.pathname.startsWith("/__mock/ai-actions/")) {
        const result = route.request().postDataJSON();
        if (server.actions[result.actionId]?.status !== "done") confirmations++;
        server.actions[result.actionId] = { status: "done", result };
        return route.fulfill({ json: { ok: true } });
      }
      if (route.request().method() === "POST") {
        const incoming: HistoryTurn[] = route.request().postDataJSON().turns;
        for (const t of incoming) if (!server.turns.has(t.id)) {
          server.turns.set(t.id, { ...t, createdAt: new Date(++clock).toISOString() });
          if (t.role === "assistant") for (const a of t.response.actions) server.actions[a.id] ??= { status: "pending" };
        }
        return route.fulfill({ json: { ok: true, turns: incoming.map(t => server.turns.get(t.id)) } });
      }
      state.gets++;
      if (state.hold) await state.hold;
      const all = [...server.turns.values()], reset = all.filter(t => t.id.startsWith("reset-")).at(-1);
      const turns = all.filter(t => !t.id.startsWith("reset-") && (!reset || (t.createdAt! > reset.createdAt! && (!t.conversationId || t.conversationId === reset.id))));
      return route.fulfill({ json: { turns: turns.slice(-50), actions: server.actions, nextCursor: null,
        ...(reset ? { reset: { id: reset.id, createdAt: reset.createdAt } } : {}) } });
    });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(input(page)).toBeVisible();
    const demo = page.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true });
    if (await demo.isVisible()) await demo.click();
    await expect.poll(() => state.gets).toBeGreaterThan(0);
    devices.push({ page, state });
  }
  return { devices, scopes, confirmations: () => confirmations, close: () => Promise.all(contexts.map(c => c.close())) };
}

test("desktop ↔ phone: deduplicated chronological turns, focus preserves draft/scroll with no Thinking; new chat propagates", async ({ browser }) => {
  const w = await world(browser);
  const [{ page: a }, { page: b, state }] = w.devices;
  try {
    await a.clock.setFixedTime(new Date("2026-12-05T08:00:00Z"));
    await b.clock.setFixedTime(new Date("2026-12-01T08:00:00Z"));
    await ask(a, "Hôm nay ai hẹn trả?"); await focus(b);
    await expect(users(b)).toHaveText(["Hôm nay ai hẹn trả?"]);
    await ask(b, "Tuần này cần trả ai?"); await focus(a);
    await expect(users(a)).toHaveText(["Hôm nay ai hẹn trả?", "Tuần này cần trả ai?"]);
    await focus(a); await focus(b);
    await expect(users(b)).toHaveCount(2);
    // Ensure this is an actual scrolled conversation, not an empty/non-scrollable viewport.
    for (let i = 0; i < 6; i++) await ask(a, `Cần xem lịch trả tiền lần ${i + 1}?`);
    await focus(b); await expect(users(b)).toHaveCount(8);
    await expect.poll(() => b.getByTestId("ai-conversation").evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(100);
    await input(b).fill("Tin đang gõ, chưa gửi");
    await b.getByTestId("ai-conversation").evaluate(el => { el.scrollTop = 0; });
    await b.waitForTimeout(150);
    const scroll = await b.getByTestId("ai-conversation").evaluate(el => el.scrollTop);
    await ask(a, "Hôm nay cần nhắc ai gấp hơn?");
    let release!: () => void;
    state.hold = new Promise<void>(r => { release = r; });
    const before = state.gets;
    await focus(b); await expect.poll(() => state.gets).toBeGreaterThan(before);
    await expect(b.getByTestId("ai-thinking")).toHaveCount(0);
    release(); state.hold = undefined;
    await expect(input(b)).toHaveValue("Tin đang gõ, chưa gửi");
    expect(await b.getByTestId("ai-conversation").evaluate(el => el.scrollTop)).toBe(scroll);
    await a.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();
    await expect(users(a)).toHaveCount(0);
    await focus(b); await expect(users(b)).toHaveCount(0);
    await expect(b.getByTestId("ai-thinking")).toHaveCount(0);
    await expect(input(b)).toHaveValue("Tin đang gõ, chưa gửi");
    await a.reload(); await expect(users(a)).toHaveCount(0);
    await expect(a.getByTestId("ai-web-sidebar")).not.toContainText("Hôm nay ai hẹn trả?");
    await ask(b, "Cần trả ai trong tuần này?"); await focus(a);
    await expect(users(a)).toHaveText(["Cần trả ai trong tuần này?"]);
  } finally { await w.close(); }
});

test("offline new chat is durable across reload and synchronizes when online", async ({ browser }) => {
  const w = await world(browser), [{ page: a, state }, { page: b }] = w.devices;
  try {
    await ask(a, "Hôm nay ai hẹn trả?"); await focus(b); await expect(users(b)).toHaveCount(1);
    state.offline = true;
    await a.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();
    await expect.poll(() => a.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("modebt:agent:")).some(k => JSON.parse(localStorage.getItem(k)!).pendingReset))).toBe(true);
    await a.reload(); await expect(input(a)).toBeVisible(); await expect(users(a)).toHaveCount(0);
    state.offline = false; await focus(a);
    await expect.poll(() => [...w.scopes.values()].some(s => [...s.turns.keys()].some(k => k.startsWith("reset-")))).toBe(true);
    await focus(b); await expect(users(b)).toHaveCount(0);
    await b.reload(); await expect(users(b)).toHaveCount(0);
  } finally { await w.close(); }
});

test("backgrounding an AI request retains both devices' messages and one final reply", async ({ browser }) => {
  const w = await world(browser), [{ page: a }, { page: b }] = w.devices;
  try {
    await a.evaluate(() => { (window as unknown as { __modebtMockAgentDelayMs: number }).__modebtMockAgentDelayMs = 1500; });
    await input(a).fill("Hôm nay ai hẹn trả?"); await input(a).press("Enter");
    await expect(a.getByTestId("ai-thinking")).toBeVisible();
    await ask(b, "Tuần này cần trả ai?"); await focus(a);
    await expect(a.getByTestId("ai-thinking")).toHaveCount(0, { timeout: 10000 });
    await expect(users(a)).toHaveCount(2);
    await expect(a.getByTestId("ai-reply")).toHaveCount(2);
    await focus(b); await expect(users(b)).toHaveCount(2);
  } finally { await w.close(); }
});

test("action confirmed on desktop becomes recorded on phone and cannot confirm twice", async ({ browser }) => {
  const w = await world(browser), [{ page: a }, { page: b }] = w.devices;
  try {
    await ask(a, "Quán cơm Bình Dân trả 20k");
    await expect(a.getByRole("button", { name: "Xác nhận", exact: true })).toBeVisible();
    await focus(b); await expect(b.getByRole("button", { name: "Xác nhận", exact: true })).toBeVisible();
    await a.getByRole("button", { name: "Xác nhận", exact: true }).click();
    await expect.poll(w.confirmations).toBe(1);
    await focus(b);
    await expect(b.getByRole("button", { name: "Xác nhận", exact: true })).toHaveCount(0);
    await expect(b.getByTestId("ai-reply")).toContainText("Đã ghi");
    await focus(b); expect(w.confirmations()).toBe(1);
  } finally { await w.close(); }
});

test("another signed-in identity never loads the previous account's cached history", async ({ browser }) => {
  const w = await world(browser), [{ page: a }] = w.devices;
  try {
    await ask(a, "Hôm nay ai hẹn trả?");
    await a.context().addInitScript(() => { (window as unknown as { __modebtMockUserId: string }).__modebtMockUserId = "another-phone-login"; });
    await a.reload(); await expect(input(a)).toBeVisible(); await expect(users(a)).toHaveCount(0);
    await expect(a.getByTestId("ai-thinking")).toHaveCount(0);
    await expect(a.getByTestId("ai-web-sidebar")).not.toContainText("Hôm nay ai hẹn trả?");
  } finally { await w.close(); }
});

test("reopening a stale local cache waits for sync without flashing the old conversation or blank marker bubbles", async ({ browser }) => {
  const w = await world(browser), [{ page: a, state }, { page: b }] = w.devices;
  try {
    await ask(a, "Hôm nay ai hẹn trả?"); await focus(b); await expect(users(b)).toHaveCount(1);
    await b.getByRole("button", { name: "Cuộc trò chuyện mới", exact: true }).click();
    await expect.poll(() => [...w.scopes.values()].some(s => [...s.turns.keys()].some(k => k.startsWith("reset-")))).toBe(true);
    let release!: () => void;
    state.hold = new Promise<void>(r => { release = r; });
    await a.context().addInitScript(() => {
      const w = window as unknown as { oldFlashed: boolean };
      w.oldFlashed = false;
      new MutationObserver(() => {
        if ([...document.querySelectorAll('[data-testid="ai-user-turn"]')].some(el => el.textContent?.includes("Hôm nay ai hẹn trả?"))) w.oldFlashed = true;
      }).observe(document, { childList: true, subtree: true });
    });
    // This device last synced over 30 minutes ago, so its cache must wait for the server.
    await a.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("modebt:agent:")) {
      const v = JSON.parse(localStorage.getItem(k)!); v.syncedAt = Date.now() - 31 * 60 * 1000; localStorage.setItem(k, JSON.stringify(v)); } });
    const before = state.gets; await a.reload();
    await expect.poll(() => state.gets).toBeGreaterThan(before);
    await expect(users(a)).toHaveCount(0); await expect(a.getByTestId("ai-thinking")).toHaveCount(0);
    release(); state.hold = undefined;
    await expect(input(a)).toBeVisible(); await expect(users(a)).toHaveCount(0);
    expect(await a.evaluate(() => (window as unknown as { oldFlashed: boolean }).oldFlashed)).toBe(false);
    await expect(a.getByTestId("ai-reply")).toHaveCount(0);
  } finally { await w.close(); }
});

test("reopening soon after a sync shows the conversation at once, before the server answers", async ({ browser }) => {
  const w = await world(browser), [{ page: a, state }] = w.devices;
  try {
    await ask(a, "Hôm nay ai hẹn trả?");
    await expect.poll(() => a.evaluate(() => Object.keys(localStorage).some(k => k.startsWith("modebt:agent:") && !!JSON.parse(localStorage.getItem(k)!).syncedAt))).toBe(true);
    let release!: () => void;
    state.hold = new Promise<void>(r => { release = r; });
    const before = state.gets; await a.reload();
    await expect.poll(() => state.gets).toBeGreaterThan(before);
    await expect(users(a)).toHaveCount(1);
    await expect(a.getByTestId("ai-thinking")).toHaveCount(0);
    release(); state.hold = undefined;
    await expect(users(a)).toHaveCount(1);
  } finally { await w.close(); }
});

test("retiring an old cache worker serves fresh bundles without reloading the draft", async ({ page }) => {
  const { readFile, writeFile } = await import("node:fs/promises");
  const file = ".expo/e2e-ai/sw.js";
  const retirement = await readFile("web/pwa/sw.js", "utf8");
  const old = `
    self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open('session-sync-old-worker').then(c => c.put('/ai/stale-probe', new Response('old-cached-bundle')))); });
    self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
    self.addEventListener('fetch', e => { if(new URL(e.request.url).pathname === '/ai/stale-probe') e.respondWith(caches.match('/ai/stale-probe')); });
  `;
  await writeFile(file, old);
  try {
    await page.goto("/");
    await expect(input(page)).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/ai/sw.js', { scope: '/ai/' });
      await navigator.serviceWorker.ready;
    });
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    expect(await page.evaluate(() => fetch('/ai/stale-probe').then(r => r.text()))).toBe('old-cached-bundle');
    await input(page).fill("Tin đang gõ vẫn còn sau khi cập nhật worker");
    await writeFile(file, retirement);
    await page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration('/ai/'); await reg?.update(); });
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).filter(r => new URL(r.scope).pathname === '/ai/').length)).toBe(0);
    expect(await page.evaluate(() => fetch('/ai/stale-probe').then(r => r.text()))).not.toBe('old-cached-bundle');
    await expect(input(page)).toHaveValue("Tin đang gõ vẫn còn sau khi cập nhật worker");
    await expect(page.getByTestId("ai-thinking")).toHaveCount(0);
  } finally {
    await writeFile(file, retirement);
    await page.evaluate(() => caches.delete('session-sync-old-worker')).catch(() => {});
  }
});
