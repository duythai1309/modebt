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

  // Original layout; the two blocks the owner removed stay gone
  await expect(page.getByText("8 tuần tới", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Lịch trình 14 ngày tới")).toHaveCount(0);

  // KPI strip
  await expect(page.locator(".ov-kpis .ov-kpi")).toHaveCount(5);
  // Legend wording: Phải thu / Phải trả
  await expect(page.locator(".ov-legend-cells")).toContainText("Phải thu");
  await expect(page.locator(".ov-legend-cells")).toContainText("Phải trả");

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

test("Nguồn vốn: 1 ô nhập + Lưu, lưu lạc quan, hoàn tác", async ({ page }) => {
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
  const tile = page.getByTestId("capital-tile");
  await expect(tile).toContainText("Chưa nhập");
  // Chỉ 1 ô nhập số vốn đang có + nút Lưu
  await tile.getByRole("button", { name: "Nhập vốn →" }).click();
  const input = tile.getByLabel("Vốn đang có (đ)");
  await expect(input).toBeFocused();
  await expect(tile.locator("input")).toHaveCount(1);
  await input.fill("60000000");
  await expect(input).toHaveValue("60.000.000");
  for (const b of await tile.getByRole("button").all()) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await tile.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByTestId("capital-total")).toHaveText("60.000.000đ");
  await expect(
    tile.getByRole("button", { name: "Sửa số vốn →" }),
  ).toBeVisible();

  // Sửa lại → lưu; rồi hoàn tác về số trước
  await tile.getByRole("button", { name: "Sửa số vốn →" }).click();
  await expect(input).toHaveValue("60.000.000");
  await input.fill("75000000");
  await input.press("Enter");
  await expect(page.getByTestId("capital-total")).toHaveText("75.000.000đ");
  await page
    .getByRole("complementary", { name: "Thông báo nguồn vốn" })
    .getByRole("button", { name: "Hoàn tác" })
    .click();
  await expect(page.getByTestId("capital-total")).toHaveText("60.000.000đ");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("Lịch → Danh sách → Lịch: card lịch co lại, không còn khoảng trắng dưới lưới", async ({
  browser,
  baseURL,
}, info) => {
  test.skip(info.project.name !== "SME Desktop", "chỉ màn rộng");
  for (const [width, sidebar] of [
    [1440, "open"],
    [1440, "collapsed"],
    [1280, "collapsed"],
  ] as const) {
    const ctx = await browser.newContext({
      baseURL,
      viewport: { width, height: 900 },
    });
    const page = await ctx.newPage();
    await page.addInitScript(
      (s) => localStorage.setItem("modebt-sidebar", s),
      sidebar,
    );
    const gapUnderGrid = () =>
      page.evaluate(() => {
        const card = document.querySelector(".ov-calendar-block")!;
        const grid = card.querySelector(".ov-grid")!;
        return (
          card.getBoundingClientRect().bottom -
          grid.getBoundingClientRect().bottom
        );
      });
    await page.goto("/so");
    await page
      .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
      .click();
    await expect(page.locator(".ov-grid")).toBeVisible();
    // Card "Tiền chưa thu nằm bao lâu" đã bỏ khỏi Tổng quan
    await expect(
      page.getByRole("heading", { name: "Tiền chưa thu nằm bao lâu" }),
    ).toHaveCount(0);
    await expect
      .poll(gapUnderGrid, { message: `${width} ${sidebar} lúc đầu` })
      .toBeLessThan(40);

    await page.getByRole("tab", { name: "Danh sách khoản" }).click();
    await expect(page.locator(".ov-grid")).toHaveCount(0);
    await page.getByRole("tab", { name: "Lịch thu – trả" }).click();
    await expect(page.locator(".ov-grid")).toBeVisible();
    await expect
      .poll(gapUnderGrid, { message: `${width} ${sidebar} sau khi đổi tab` })
      .toBeLessThan(40);
    await ctx.close();
  }
});
