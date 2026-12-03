import { test, expect } from "@playwright/test";
// Chỉ phần đầu Tổng quan theo kiểu dễ đọc (người dùng giữ phần này); nửa dưới giữ giao diện cũ.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-03T03:00:00Z") });
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("capital-tile")).toBeVisible();
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
});

test("phần đầu Tổng quan: nhãn bằng lời, 2 dòng phụ viết thành câu, chữ đủ lớn", async ({
  page,
  isMobile,
}) => {
  for (const width of isMobile ? [390] : [1440, 1280]) {
    await page.setViewportSize({ width, height: isMobile ? 844 : 1000 });
    const top = page.locator(".ov-elder-top");
    await expect(top.getByText("Cập nhật trực tiếp", { exact: false })).toHaveCount(0);
    await expect(top.locator(".ov-kpi-label")).toHaveText([
      "Tiền vốn của tiệm",
      "Khách còn nợ tiệm",
      "Tiệm còn nợ nhà cung cấp",
    ]);
    await expect(top.getByTestId("capital-total")).toHaveText("Chưa nhập tiền vốn");
    await expect(top.locator(".ov-kpis-secondary")).toContainText(
      "7 ngày tới: khách hẹn trả 120.000đ, tiệm phải trả 1.450.000đ.",
    );
    await expect(top.locator(".ov-kpis-secondary")).toContainText(
      "Trễ hẹn: 2 khoản — khách còn nợ 100.000đ.",
    );
    const smallest = await top.evaluate((el) =>
      Math.min(
        ...[...el.querySelectorAll<HTMLElement>("*")]
          .filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
          .map((e) => parseFloat(getComputedStyle(e).fontSize)),
      ),
    );
    expect(smallest).toBeGreaterThanOrEqual(15);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  // Nửa dưới giữ như cũ.
  await expect(page.getByRole("heading", { name: "Đối tác cần theo dõi" })).toBeVisible();
});
