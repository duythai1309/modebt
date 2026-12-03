import { test, expect } from "@playwright/test";

const retiredLinks =
  'a[href^="/reports"], a[href="/import"], a[href^="/import?"], a[href^="/cashflow"]';

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ||
      ["data:", "blob:"].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
});

test("old reports, image import and cashflow bookmarks redirect to the overview", async ({
  page,
}) => {
  for (const route of ["/reports?days=14#dong-tien", "/import", "/cashflow"]) {
    const response = await page.goto(route);
    expect(response?.status()).toBeLessThan(400);
    await expect(page).toHaveURL((url) => url.pathname === "/so");
    await expect(
      page.getByRole("button", {
        name: "Xem thử với dữ liệu mẫu",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.locator(retiredLinks)).toHaveCount(0);
  }
});

test("navigation, overview, party books, AI and landing have no retired-page links", async ({
  page,
}) => {
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("capital-tile")).toBeVisible();
  await expect(
    page.locator('nav[aria-label="Menu Modebt"]').first().locator("a"),
  ).toHaveText([
    "Trợ lý AI",
    "Tổng quan",
    "Khách hàng",
    "Nhà cung cấp",
    "Cài đặt",
  ]);
  // Trợ lý AI là trang chính: mục đầu menu và logo đều mở /ai.
  await expect(
    page.locator('nav[aria-label="Menu Modebt"]').first().locator("a").first(),
  ).toHaveAttribute("href", "/ai");
  await expect(page.getByText("Báo cáo đầy đủ →", { exact: true })).toHaveCount(
    0,
  );
  for (const path of ["/customers", "/suppliers", "/so"]) {
    const menu = page.locator(".compact-menu");
    if (
      (await menu.isVisible()) &&
      !(await menu.evaluate((e) => (e as HTMLDetailsElement).open))
    )
      await menu.locator("summary").click();
    await page.locator(`nav a[href="${path}"]:visible`).first().click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(page.locator(retiredLinks)).toHaveCount(0);
  }
  const tile = page.getByTestId("capital-tile");
  await tile.getByRole("button", { name: "Nhập tiền vốn" }).click();
  await tile.getByLabel("Vốn đang có (đ)").fill("5000000");
  await tile.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByTestId("capital-total")).toHaveText("5.000.000đ");
  await page.goto("/");
  await expect(page.locator(retiredLinks)).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Tổng quan mẫu", exact: true, includeHidden: true }),
  ).toHaveAttribute("href", "/so");
});
