import { test, expect } from "@playwright/test";
import { calendarToday, shiftDay } from "../lib/core/calendar";

test("round 6 dashboard calendar and quick actions", async ({ page }) => {
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
    }),
  );
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.locator(".r6-metrics .r6-metric")).toHaveCount(4);
  await expect(page.getByTestId("total-receivable")).toHaveText("730.000đ");
  await expect(
    page.getByText("Chưa hẹn ngày", { exact: true }).first(),
  ).toBeVisible();
  const calendar = page.getByRole("region", {
    name: "Lịch thu trả",
    exact: true,
  });
  const today = calendarToday();
  const day = calendar.locator('[data-date="' + today + '"]');
  const collect = day.locator('[data-kind="collect"]');
  const pay = calendar.locator(
    '[data-event-date="' + shiftDay(today, 3) + '"][data-kind="pay"]',
  );
  await expect(collect).toBeVisible();
  await expect(pay).toBeVisible();
  const mobile = page.viewportSize()!.width < 600;
  await expect(collect.locator(".r6-chip-copy")).toHaveCSS("display", mobile ? "none" : "flex");
  await expect(collect).toHaveCSS(
    "background-color",
    mobile ? "rgb(34, 122, 71)" : "rgb(221, 242, 228)",
  );
  await expect(pay).toHaveCSS(
    "background-color",
    mobile ? "rgb(177, 77, 24)" : "rgb(255, 231, 209)",
  );
  await day.click();
  await expect(page.getByRole("dialog")).toContainText("Quán cơm Bình Dân");
  await expect(page.getByRole("dialog")).toContainText("70.000đ");
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Nhận tiền", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await day.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    calendar.locator('[data-date="' + shiftDay(today, 1) + '"]'),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  const month = await calendar.locator(".r6-calendar-toolbar h3").innerText();
  await calendar
    .getByRole("button", { name: "Tháng sau", exact: true })
    .click();
  await expect(calendar.locator(".r6-calendar-toolbar h3")).not.toHaveText(
    month,
  );
  await calendar
    .getByRole("button", { name: "Tháng trước", exact: true })
    .click();
  await expect(calendar.locator(".r6-calendar-toolbar h3")).toHaveText(month);
  await expect(day).toBeVisible();
  if (!mobile) {
    await calendar.getByRole("button", { name: "Tuần", exact: true }).click();
    await expect(
      calendar.getByRole("grid", { name: "Lịch tuần" }),
    ).toBeVisible();
    await calendar.getByRole("button", { name: "Tháng", exact: true }).click();
  }
  await calendar.getByRole("button", { name: "Chỉ trả", exact: true }).click();
  await expect(calendar.locator('[data-kind="collect"]')).toHaveCount(0);
  await expect(calendar.locator('[data-kind="pay"]').first()).toBeVisible();
  await calendar.getByRole("button", { name: "Tất cả", exact: true }).click();
  await calendar
    .getByRole("button", { name: "Lịch trình", exact: true })
    .click();
  await expect(
    calendar.getByRole("heading", { name: "Quá hạn", exact: true }),
  ).toBeVisible();
  await calendar.getByRole("button", { name: "Tháng", exact: true }).click();
  await expect(day).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(async () => {
    window.scrollTo(0, 0);
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await page.screenshot({
    path: "docs/screens/r6-dashboard-" + page.viewportSize()!.width + ".png",
    fullPage: true,
  });
  await calendar
    .getByRole("button", { name: "Ghi lời hẹn", exact: true })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Tiếp tục", exact: true })
    .click();
  await page.getByLabel("Ngày hẹn", { exact: true }).fill(shiftDay(today, 2));
  await page
    .getByRole("button", { name: "Lưu hẹn thanh toán", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    calendar.locator(
      '[data-date="' + shiftDay(today, 2) + '"] [data-kind="collect"]',
    ),
  ).toBeVisible();
});
