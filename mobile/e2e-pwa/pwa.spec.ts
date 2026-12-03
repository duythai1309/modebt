import { expect, test, type Page } from "@playwright/test";

test("denied web microphone permission shows a Vietnamese recovery message", async ({
  page,
}) => {
  await fakeBackend(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await page.goto("/ai");
  await expect(page.getByText(/Sổ thử PWA/).first()).toBeVisible();
  await page
    .getByRole("button", { name: "Nói với trợ lý", exact: true })
    .click();
  await expect(page.getByText(/Trình duyệt chưa cho dùng micrô/)).toBeVisible();
  await page.getByRole("button", { name: "Huỷ ghi âm", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" }),
  ).toBeVisible();
});
const userId = "10000000-0000-4000-8000-000000000001";
const shopId = "20000000-0000-4000-8000-000000000001";
function jwt() {
  const encode = (x: unknown) =>
    Buffer.from(JSON.stringify(x)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.${Buffer.from("signature").toString("base64url")}`;
}
async function fakeBackend(page: Page, cookie = true) {
  let signups = 0,
    transcribed = false;
  const accessToken = jwt();
  const origin = "http://127.0.0.1:8096";
  if (cookie) {
    await page
      .context()
      .addCookies([
        { name: "fixture-session", value: userId, url: origin, httpOnly: true },
      ]);
  } else {
    // Seed a previously signed-in anonymous user once, then let reload use persisted storage.
    await page.addInitScript(
      ({ accessToken, userId }) => {
        if (sessionStorage.getItem("fixture-started")) return;
        sessionStorage.setItem("fixture-started", "1");
        localStorage.setItem(
          "sb-pwa-auth-token",
          JSON.stringify({
            access_token: accessToken,
            refresh_token: "fake-refresh",
            token_type: "bearer",
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            user: {
              id: userId,
              is_anonymous: true,
              aud: "authenticated",
              app_metadata: {},
              user_metadata: {},
            },
          }),
        );
      },
      { accessToken, userId },
    );
  }
  await page.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.hostname === "pwa.supabase.test") {
      expect(url.pathname).toBe("/auth/v1/signup");
      signups++;
      return route.fulfill({
        json: {
          access_token: accessToken,
          refresh_token: "fake-refresh",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: {
            id: userId,
            aud: "authenticated",
            role: "authenticated",
            is_anonymous: true,
            app_metadata: { provider: "anonymous", providers: ["anonymous"] },
            user_metadata: {},
            created_at: new Date().toISOString(),
          },
        },
      });
    }
    // No request may reach a real backend in this suite.
    expect(url.origin).toBe(origin);
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const headers = await request.allHeaders();
    const hasCookie =
      headers.cookie?.includes("fixture-session=" + userId) ?? false;
    expect(hasCookie).toBe(cookie);
    if (url.pathname === "/api/session") {
      expect(headers.authorization).toBeUndefined();
      return route.fulfill(
        hasCookie
          ? {
              json: {
                id: userId,
                email: "owner@example.test",
                isAnonymous: false,
              },
            }
          : { status: 401, json: { error: "No cookie session" } },
      );
    }
    expect(headers.authorization).toBe(
      cookie ? undefined : `Bearer ${accessToken}`,
    );
    const path = url.pathname;
    const me = { id: "member", userId, shopId, role: "owner", name: "Chủ sổ" };
    const fixtures: Record<string, unknown> = {
      "/api/ai/history":
        request.method() === "POST"
          ? { ok: true }
          : { turns: [], actions: {}, nextCursor: null },
      "/api/shop": {
        id: shopId,
        name: "Sổ thử PWA",
        ownerId: userId,
        createdAt: new Date().toISOString(),
      },
      "/api/customers": [],
      "/api/members": { me, members: [me] },
      "/api/reports": {
        totalOutstanding: 0,
        totalPayable: 0,
        collectFirst: [],
        payableSchedule: [],
        dueWithin7Days: 0,
      },
      "/api/ai/todos": {
        items: [],
        source: "rules",
        generatedAt: new Date().toISOString(),
      },
      "/api/ai/agent": {
        reply: "Mình đã tra sổ thử PWA.",
        actions: [],
        cards: [],
        toolsUsed: [],
        suggestions: [],
        usedAi: false,
      },
    };
    if (path === "/api/ai/transcribe") {
      const body = request.postDataBuffer()!.toString();
      expect(request.headers()["content-type"]).toContain(
        "multipart/form-data",
      );
      expect(body).toContain('filename="voice.webm"');
      expect(body).toContain("audio/webm");
      transcribed = true;
      return route.fulfill({ json: { text: "Hôm nay ai hẹn trả?" } });
    }
    expect(path in fixtures).toBe(true);
    return route.fulfill({ json: fixtures[path] });
  });
  return { signups: () => signups, transcribed: () => transcribed };
}
test("/ai loads assets and PWA metadata; anonymous session and ledger survive reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      !(
        new URL(m.location().url || "about:blank").pathname ===
          "/api/session" && m.text().includes("401")
      )
    )
      errors.push(m.text());
  });
  const backend = await fakeBackend(page, false);
  await page.goto("/ai");
  await expect(page).toHaveTitle("Modebt AI");
  await expect(page.getByText("Modebt AI", { exact: true })).toBeVisible();
  await expect(page.getByText(/Sổ thử PWA/).first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nói với trợ lý", exact: true }),
  ).toBeVisible();
  await expect(page.locator('meta[name="viewport"]')).toHaveCount(1);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /viewport-fit=cover/,
  );
  const manifest = await page.request.get("/ai/manifest.webmanifest");
  expect(await manifest.json()).toMatchObject({
    name: "Modebt AI",
    scope: "/ai",
    start_url: "/ai",
    display: "standalone",
  });
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((r) => /\.(?:js|ttf|css|png)(?:\?|$)/.test(r.name))
        .every((r) => new URL(r.name).pathname.startsWith("/ai/")),
    ),
  ).toBe(true);
  await page
    .getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" })
    .fill("Hôm nay ai hẹn trả?");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(page.getByText("Mình đã tra sổ thử PWA.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Sổ thử PWA/).first()).toBeVisible();
  await expect(page.getByText("Mình đã tra sổ thử PWA.")).toBeVisible();
  expect(backend.signups()).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("web microphone records a real MediaRecorder blob and transcribes it", async ({
  page,
}) => {
  const backend = await fakeBackend(page);
  await page.goto("/ai");
  await expect(page.getByText(/Sổ thử PWA/).first()).toBeVisible();
  await page
    .getByRole("button", { name: "Nói với trợ lý", exact: true })
    .click();
  await expect(page.getByText("Đang nghe…", { exact: true })).toBeVisible();
  // Capture some fake device audio so the MediaRecorder payload is nonempty.
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Nói xong", exact: true }).click();
  await expect(page.getByText("Mình đã tra sổ thử PWA.")).toBeVisible();
  expect(backend.transcribed()).toBe(true);
});

test("reopening /ai shows the saved conversation before the ledger finishes loading", async ({
  page,
}) => {
  await fakeBackend(page);
  await page.goto("/ai");
  await expect(page.getByText(/Sổ thử PWA/).first()).toBeVisible();
  const box = page.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" });
  await box.fill("Tuần này cần trả bao nhiêu?");
  await box.press("Enter");
  await expect(page.getByText("Mình đã tra sổ thử PWA.")).toBeVisible();
  // The account's shop and a recent history sync are remembered on this device.
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).some((k) => k.startsWith("modebt:agent:scope:")) &&
        Object.keys(localStorage).some((k) => k.startsWith("modebt:agent:2") && !!JSON.parse(localStorage.getItem(k)!).syncedAt),
      ),
    )
    .toBe(true);
  // Reopen with the ledger and history requests stalled: the conversation must already be on screen.
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  for (const path of ["**/api/shop", "**/api/members", "**/api/ai/history**"])
    await page.route(path, async (route) => {
      await held;
      await route.fallback();
    });
  await page.reload();
  await expect(page.getByText("Tuần này cần trả bao nhiêu?")).toBeVisible();
  await expect(page.getByText("Mình đã tra sổ thử PWA.")).toBeVisible();
  release();
  await expect(page.getByText(/Sổ thử PWA/).first()).toBeVisible();
  await expect(page.getByText("Tuần này cần trả bao nhiêu?")).toBeVisible();
});
