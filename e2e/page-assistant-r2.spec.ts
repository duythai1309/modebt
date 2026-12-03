import { test, expect, type Page } from "@playwright/test";
import type { AgentRequest } from "../lib/contracts";
import { mkdir } from "node:fs/promises";

async function send(page: Page) {
  await page.locator("#moni-question").fill("Giải thích giúp tôi");
  await page
    .locator(".moni-composer")
    .getByRole("button", { name: "Gửi", exact: true })
    .click();
  await expect(page.locator(".moni-assistant").last()).toContainText(
    "Phản hồi mock",
  );
}
async function navigate(page: Page, path: string) {
  await page.evaluate(
    (path) =>
      (
        window as unknown as { next: { router: { push(path: string): void } } }
      ).next.router.push(path),
    path,
  );
  await expect(page).toHaveURL((url) => url.pathname === path);
}
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) &&
      !["data:", "blob:"].includes(url.protocol)
    )
      return route.abort();
    if (url.pathname.startsWith("/api/"))
      return route.fulfill({
        status: 501,
        json: { error: "Chỉ dùng API mock được khai báo trong test" },
      });
    return route.continue();
  });
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("total-receivable")).toBeVisible();
});

test("window sends visible text, open dialog and the original focused label, without values or Modebt", async ({
  page,
}) => {
  const requests: AgentRequest[] = [];
  await page.route("**/api/ai/agent", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        reply: "Phản hồi mock",
        actions: [],
        suggestions: [],
        cards: [],
        toolsUsed: [],
        usedAi: false,
      },
    });
  });
  await page.locator("main.app-main").evaluate((main) => {
    const fixture = document.createElement("section");
    fixture.innerHTML =
      '<p style="position:fixed;top:4px;left:4px;z-index:40">VISIBLE_TOP 0901234567</p><p style="position:fixed;top:200vh">OFFSCREEN_BOTTOM</p><p hidden>HIDDEN_TEXT</p><button style="position:fixed;top:40px">BUTTON_SECRET</button><div style="position:fixed;top:70px;left:4px;height:20px;width:300px;overflow:hidden"><p style="margin-top:100px">CLIPPED_TEXT</p></div>';
    main.append(fixture);
    const dialog = document.createElement("dialog");
    dialog.innerHTML =
      '<h2>Phiếu đang sửa 0901234567</h2><label for="r2-field">Số tiền đang sửa</label><input id="r2-field" value="PRIVATE_VALUE"><button>DIALOG_BUTTON_SECRET</button>';
    document.body.append(dialog);
    dialog.showModal();
    (dialog.querySelector("input") as HTMLInputElement).focus();
  });
  // Modebt can be opened above an existing sheet, without closing that sheet.
  await page.keyboard.press("Control+k");
  await expect(page.locator(".moni-panel")).toBeVisible();
  await send(page);
  const context = requests[0].pageContext!;
  expect(context.window?.viewport).toContain("VISIBLE_TOP •••••••567");
  expect(context.window?.viewport).not.toMatch(
    /OFFSCREEN_BOTTOM|HIDDEN_TEXT|BUTTON_SECRET|CLIPPED_TEXT|Câu hỏi của anh|Phản hồi mock/,
  );
  expect(context.window?.dialog).toContain("Phiếu đang sửa •••••••567");
  expect(context.window?.dialog).not.toMatch(
    /PRIVATE_VALUE|DIALOG_BUTTON_SECRET|Trợ lý Modebt AI/,
  );
  expect(context.window?.focus).toBe("Số tiền đang sửa");
  expect(JSON.stringify(context.window)).not.toContain("0901234567");
  await page.keyboard.press("Escape");
  await page
    .locator("dialog:not(.moni-panel)")
    .evaluate((el) => (el as HTMLDialogElement).close());
  await page.locator("main.app-main").evaluate((main) => {
    const p = document.createElement("p");
    p.textContent = "SCROLLED_INTO_VIEW";
    p.style.cssText = "position:absolute;top:3000px;left:40px";
    main.append(p);
    p.scrollIntoView();
  });
  await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
  await send(page);
  expect(requests[1].pageContext?.window?.viewport).toContain(
    "SCROLLED_INTO_VIEW",
  );
  expect(requests[1].pageContext?.window?.viewport).not.toContain(
    "OFFSCREEN_BOTTOM",
  );
  expect(requests[1].pageContext?.window?.dialog).toBe("");
  expect(requests[1].pageContext?.window?.focus).toBe("");
});

test("detail sends only its party and displayed history; mobile tools stay on one line", async ({
  page,
}, info) => {
  const requests: AgentRequest[] = [];
  await page.route("**/api/ai/agent", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        reply: "Phản hồi mock",
        actions: [],
        suggestions: [],
        cards: [],
        toolsUsed: [],
        usedAi: false,
      },
    });
  });
  for (const role of ["customers", "suppliers"]) {
    await navigate(page, `/${role}`);
    const links = page.locator(`a.pb-name[href^="/${role}/"]:visible`);
    const href = (await links.first().getAttribute("href"))!;
    const other = await links.nth(1).innerText();
    await links.first().click();
    await expect(page).toHaveURL((url) => url.pathname === href);
    const detail = page.getByTestId("party-detail").filter({ visible: true });
    await expect(detail).toBeVisible();
    await expect(detail).not.toHaveAttribute("aria-busy", "true");
    await expect(
      page
        .locator(
          `[data-assistant-party-id="${href.split("/")[2]}"] [data-assistant-entry]`,
        )
        .first(),
    ).toBeAttached();
    await page.getByRole("button", { name: "Mở Trợ lý Modebt AI" }).click();
    await send(page);
    const context = requests.at(-1)!.pageContext!;
    expect(context.partyId).toBe(href.split("/")[2]);
    const summary = JSON.parse(context.summary);
    expect(summary.currentParty.name).toBeTruthy();
    expect(summary.recentHistory.length).toBeGreaterThan(0);
    expect(summary.recentHistory.length).toBeLessThanOrEqual(10);
    expect(summary.parties).toBeUndefined();
    expect(context.summary).not.toContain(other);
    expect(context.window?.viewport).not.toContain(other);
    // Force a long name so a short mock name cannot hide wrapping defects.
    await page.locator(".moni-chip").evaluate((el) => {
      el.textContent =
        "Đang xem: Nhà cung cấp có tên rất dài để kiểm tra bố cục";
    });
    const [chip, fresh] = await page
      .locator(".moni-tools button")
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            top: r.top,
            bottom: r.bottom,
            height: r.height,
            right: r.right,
          };
        }),
      );
    if (info.project.name.includes("Mobile")) {
      expect(Math.abs(chip.top - fresh.top)).toBeLessThan(2);
      expect(chip.height).toBeLessThanOrEqual(46);
      expect(fresh.right).toBeLessThanOrEqual(390);
    }
    if (role === "suppliers") {
      await mkdir("docs/screens", { recursive: true });
      await page.screenshot({
        path: `docs/screens/page-assistant-r2-${info.project.name.includes("Mobile") ? "mobile" : "desktop"}.png`,
      });
    }
    await page.keyboard.press("Escape");
  }
});
