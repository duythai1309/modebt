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
    await expect(
      top.getByText("Cập nhật trực tiếp", { exact: false }),
    ).toHaveCount(0);
    await expect(top.locator(".ov-kpi-label")).toHaveText([
      "Tiền vốn của tiệm",
      "Khách còn nợ tiệm",
      "Tiệm còn nợ nhà cung cấp",
    ]);
    await expect(top.getByTestId("capital-total")).toHaveText(
      "Chưa nhập tiền vốn",
    );
    const week = top.locator(".ov-fu-week");
    await expect(week.locator(".ov-fu-title")).toHaveText("Sắp đến hạn trả");
    await expect(week.locator(".ov-fu-sub")).toHaveText("Từ hôm nay 03/12 đến 09/12");
    await expect(week).toContainText("Khách hẹn sẽ trả tiệm120.000đ");
    await expect(week).toContainText("Tiệm phải trả nhà cung cấp1.450.000đ");
    const late = top.locator(".ov-fu-late.has-late");
    await expect(late.locator(".ov-fu-badge")).toHaveText("2 khoản");
    await expect(late).toContainText("Khách trễ hẹn, còn nợ100.000đ");
    await expect(late).toContainText("Tiệm trễ hạn trả nhà cung cấpKhông có");
    // Mỗi thẻ có biểu tượng ở tiêu đề.
    await expect(top.locator(".ov-ico svg")).toHaveCount(5);
    const smallest = await top.evaluate((el) =>
      Math.min(
        ...[...el.querySelectorAll<HTMLElement>("*")]
          .filter(
            (e) =>
              e.offsetParent &&
              [...e.childNodes].some(
                (n) => n.nodeType === 3 && n.textContent!.trim(),
              ),
          )
          .map((e) => parseFloat(getComputedStyle(e).fontSize)),
      ),
    );
    expect(smallest).toBeGreaterThanOrEqual(15);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  // Nửa dưới giữ như cũ.
  await expect(
    page.getByRole("heading", { name: "Đối tác cần theo dõi" }),
  ).toBeVisible();
});
