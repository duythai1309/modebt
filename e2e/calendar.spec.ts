import { test, expect } from "@playwright/test";
import { calendarToday, shiftDay } from "../lib/core/calendar";

test("calendar-first overview: KPIs, calendar, day panel, sortable list", async ({
  page,
}) => {
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
    }),
  );
  const mobile = page.viewportSize()!.width < 600;
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();

  // KPI strip
  await expect(page.locator(".ov-kpis .ov-kpi")).toHaveCount(4);

  // Calendar: today is selected, month grid has 42 cells
  const calendar = page.getByRole("region", { name: "Lịch thu trả" });
  const today = calendarToday();
  await expect(calendar.locator(".ov-day")).toHaveCount(42);
  await expect(calendar.locator(`[data-date="${today}"]`)).toHaveAttribute(
    "aria-selected",
    "true",
  );

  // Picking another day updates the day panel
  const target = shiftDay(today, 1);
  await calendar.locator(`[data-date="${target}"]`).click();
  await expect(
    page.getByRole("region", { name: "Chi tiết ngày đã chọn" }),
  ).toContainText("Ngày mai");

  // Keyboard navigation moves the selection
  await page.keyboard.press("ArrowRight");
  await expect(
    calendar.locator(`[data-date="${shiftDay(target, 1)}"]`),
  ).toHaveAttribute("aria-selected", "true");

  // Month navigation round-trip
  const title = calendar.locator(".ov-cal-nav h2");
  const month = await title.innerText();
  await calendar.getByRole("button", { name: "Tháng sau" }).click();
  await expect(title).not.toHaveText(month);
  await calendar.getByRole("button", { name: "Hôm nay", exact: true }).click();
  await expect(title).toHaveText(month);

  // Filter: only payables
  await calendar.getByRole("button", { name: "Trả", exact: true }).click();
  await expect(calendar.locator('[data-kind="collect"]')).toHaveCount(0);
  await calendar.getByRole("button", { name: "Tất cả", exact: true }).click();

  // Week view
  await calendar.getByRole("button", { name: "Tuần", exact: true }).click();
  await expect(calendar.getByRole("grid", { name: "Lịch tuần" })).toBeVisible();
  await expect(calendar.locator(".ov-day")).toHaveCount(7);
  await calendar.getByRole("button", { name: "Tháng", exact: true }).click();

  // Sortable list: sort by amount (largest first) and check ordering
  await page.getByRole("tab", { name: /Danh sách khoản/ }).click();
  const list = page.locator(".ov-items");
  await list.getByRole("combobox").selectOption("amount:-1");
  const amounts = await list
    .locator("tbody td.num:not([data-label='Tổng số dư'])")
    .allInnerTexts();
  const values = amounts.map((t) => Number(t.replace(/[^\d]/g, "")));
  expect(values.length).toBeGreaterThan(1);
  expect([...values].sort((a, b) => b - a)).toEqual(values);

  // Status tab filters rows
  await list.getByRole("tab", { name: /Chưa hẹn/ }).click();
  for (const badge of await list.locator(".ov-badge").allInnerTexts())
    expect(badge).toBe("Chưa hẹn ngày");

  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({
    path: `docs/screens/overview-${mobile ? 390 : 1440}.png`,
    fullPage: true,
  });
});
