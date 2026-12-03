import { expect, test } from "@playwright/test";

const UA = {
  ios26: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  ios17: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  zalo: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/598",
};
for (const [name, ua] of Object.entries(UA))
  test(`hướng dẫn cài ra màn hình chính trên iPhone (${name})`, async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: ua, viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto("/");
    await page.getByRole("button", { name: "Mở menu", exact: true }).click();
    const guide = page.getByTestId("install-guide");
    await expect(guide).toBeVisible();
    const title = page.getByTestId("install-guide-title");
    if (name === "ios17") {
      await expect(title).toHaveText("Safari · iOS 18 trở xuống");
      await expect(guide).toContainText("hình vuông có mũi tên đi lên");
    } else {
      await expect(title).toHaveText("Safari · iOS 26 trở lên");
      await expect(guide).toContainText("Mở dưới dạng ứng dụng web");
    }
    await expect(page.getByTestId("install-open-safari")).toHaveCount(name === "zalo" ? 1 : 0);
    await page.getByTestId("install-guide-other").click();
    await expect(page.getByTestId("install-guide-alt")).toBeVisible();
    await page.screenshot({ path: `test-results/install-guide-${name}.png` });
    // Dismiss, then reopen from the drawer.
    await page.getByRole("button", { name: "Ẩn gợi ý cài đặt" }).click();
    await expect(guide).toHaveCount(0);
    await page.getByTestId("install-hint-reopen").click();
    await expect(page.getByTestId("install-guide")).toBeVisible();
    await ctx.close();
  });
