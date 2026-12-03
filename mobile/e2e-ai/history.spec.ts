import { expect, test, type BrowserContext } from "@playwright/test";
import type { HistoryTurn } from "../shared/contracts";
test("same mock shop syncs across phone/desktop and survives a VN midnight", async ({
  browser,
}) => {
  const turns = new Map<string, HistoryTurn>();
  const namespace = `history-${Date.now()}`;
  async function setup(ctx: BrowserContext) {
    await ctx.addInitScript(
      (scope) => localStorage.setItem("modebt:mock-history-test-scope", scope),
      namespace,
    );
    await ctx.route("**/__mock/ai-history?*", async (route) => {
      if (route.request().method() === "POST") {
        for (const t of route.request().postDataJSON().turns)
          if (!turns.has(t.id)) turns.set(t.id, t);
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({
        json: { turns: [...turns.values()], actions: {}, nextCursor: null },
      });
    });
  }
  const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
    }),
    desktop = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
  await setup(phone);
  await setup(desktop);
  try {
    const a = await phone.newPage();
    await a.clock.install({ time: new Date("2026-12-02T16:59:50Z") });
    await a.goto("/");
    await a
      .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
      .click();
    await a
      .getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" })
      .fill("Hôm nay ai hẹn trả?");
    await a.getByRole("button", { name: "Gửi", exact: true }).click();
    await expect(a.getByTestId("ai-reply")).toContainText(
      "Khách hẹn trả hôm nay",
    );
    await expect.poll(() => turns.size).toBe(2);
    const b = await desktop.newPage();
    await b.goto("/");
    await expect(b.getByTestId("ai-reply")).toContainText(
      "Khách hẹn trả hôm nay",
    );
    await expect(
      b
        .getByTestId("ai-conversation")
        .getByText("Hôm nay ai hẹn trả?", { exact: true }),
    ).toBeVisible();
    await a.clock.setFixedTime(new Date("2026-12-02T17:01:00Z"));
    await a.reload();
    await expect(a.getByTestId("ai-reply")).toContainText(
      "Khách hẹn trả hôm nay",
    );
    await expect(a.getByTestId("chat-date-divider")).toContainText("2/12/2026");
  } finally {
    await phone.close();
    await desktop.close();
  }
});
