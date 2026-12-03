import { test, expect, type Page } from "@playwright/test";
import { shiftDay } from "../lib/core/calendar";

const today = "2026-12-03";
const screens = "docs/screens/ux-0312";

// No browser request in these tests may reach a real service.
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ||
      ["blob:", "data:"].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
  await page.clock.install({ time: new Date(`${today}T03:00:00Z`) });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
    });
  });
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("capital-tile")).toBeVisible();
});

async function noOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}
async function entry(page: Page) {
  const menu = page.locator(".compact-menu");
  if (await menu.isVisible()) {
    if (!(await menu.evaluate((e) => (e as HTMLDetailsElement).open)))
      await menu.locator("summary").click();
    await menu.getByRole("button", { name: /Ghi khoản mới/ }).click();
  } else
    await page
      .locator(".sidebar")
      .getByRole("button", { name: /Ghi khoản mới/ })
      .click();
  await expect(page.getByRole("dialog")).toBeVisible();
}
async function selectDay(page: Page, date: string) {
  await page.locator(`.ov-day[data-date="${date}"]`).click();
  const pop = page.getByTestId("day-popover");
  if (await pop.isVisible()) await page.keyboard.press("Escape");
  const panel = page.getByRole("region", { name: "Chi tiết ngày đã chọn" });
  await expect(panel.locator("h2")).toContainText(
    date.slice(8) + "/" + date.slice(5, 7),
  );
  return panel;
}

test("A3: three primary KPIs lead, secondary figures stay smaller at 1440/1280/390", async ({
  page,
  isMobile,
}) => {
  const widths = isMobile ? [390] : [1440, 1280];
  for (const width of widths) {
    await page.setViewportSize({ width, height: isMobile ? 844 : 1000 });
    const primary = page.getByRole("group", { name: "Chỉ số chính" });
    const secondary = page.getByRole("group", { name: "Theo dõi thêm" });
    await expect(primary.locator(".ov-kpi")).toHaveCount(3);
    await expect(primary.locator(".ov-kpi-label")).toHaveText([
      "Nguồn vốn",
      "Phải thu",
      "Phải trả",
    ]);
    await expect(secondary.locator(".ov-kpi")).toHaveCount(2);
    await expect(
      primary.getByRole("button", { name: "Nhập vốn →" }),
    ).toBeVisible();
    const sizes = await page
      .locator(".ov-kpi-value")
      .evaluateAll((es) =>
        es.map((e) => parseFloat(getComputedStyle(e).fontSize)),
      );
    expect(Math.min(...sizes.slice(0, 3))).toBeGreaterThan(
      Math.max(...sizes.slice(3)),
    );
    const capital = (await primary.locator(".ov-kpi").nth(0).boundingBox())!;
    const receive = (await primary.locator(".ov-kpi").nth(1).boundingBox())!;
    const pay = (await primary.locator(".ov-kpi").nth(2).boundingBox())!;
    if (width > 720) {
      expect(Math.abs(capital.y - receive.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(capital.y - pay.y)).toBeLessThanOrEqual(1);
    }
    expect((await secondary.boundingBox())!.y).toBeGreaterThanOrEqual(
      pay.y + pay.height,
    );
    expect(
      await page
        .getByTestId("total-receivable")
        .evaluate((e) => getComputedStyle(e).color),
    ).toBe("rgb(21, 128, 61)");
    expect(
      await page
        .getByTestId("total-payable")
        .evaluate((e) => getComputedStyle(e).color),
    ).toBe("rgb(29, 78, 216)");
    await noOverflow(page);
    await page.screenshot({
      path: `${screens}/a3-after-${width}.png`,
      fullPage: true,
      animations: "disabled",
    });
  }
  // Both secondary tiles still open their original filters.
  await page
    .locator(".ov-kpis-secondary button")
    .filter({ hasText: "7 ngày tới" })
    .click();
  await expect(
    page.locator(".ov-items").getByRole("tab", { name: /7 ngày tới/ }),
  ).toHaveAttribute("aria-selected", "true");
  await page
    .locator(".ov-kpis-secondary button")
    .filter({ hasText: "Nợ quá hạn" })
    .click();
  await expect(
    page.locator(".ov-items").getByRole("tab", { name: /Quá hạn/ }),
  ).toHaveAttribute("aria-selected", "true");
});

test("A1/A2: labels change while entry kinds, shorthand and voice review still work", async ({
  page,
}) => {
  await entry(page);
  const sheet = page.getByRole("dialog");
  await expect(
    sheet.getByRole("group", { name: "Loại giao dịch" }).getByRole("button"),
  ).toHaveText(["Khách mua chịu", "Khách trả nợ", "Nhập hàng trả sau"]);
  await expect(sheet).not.toContainText(/Gõ.*85k.*cũng hiểu/i);
  await sheet
    .getByLabel("Chọn khách", { exact: true })
    .selectOption("00000000-0000-4000-8000-000000000003");
  await sheet.getByLabel("Số tiền", { exact: true }).fill("85k");
  await expect(sheet.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "85.000",
  );
  await expect(sheet.getByTestId("entry-preview")).toHaveText("155.000đ");
  await noOverflow(page);
  await sheet.screenshot({
    path: `${screens}/a1-a2-after-${page.viewportSize()!.width}.png`,
    animations: "disabled",
  });
  await sheet
    .getByRole("button", { name: "Khách trả nợ", exact: true })
    .click();
  await expect(sheet.getByTestId("entry-preview")).toHaveText("-15.000đ");
  await sheet
    .getByRole("button", { name: "Nhập hàng trả sau", exact: true })
    .click();
  await expect(sheet.getByLabel("Chọn nhà cung cấp")).toBeVisible();
  await expect(sheet.getByText("Hạn trả", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Nói thay gõ", exact: true }).click();
  await sheet
    .getByLabel("Lời ghi nhanh")
    .fill("Quán cơm Bình Dân lấy hàng 85k");
  await sheet
    .getByRole("button", { name: "Kiểm tra khoản ghi", exact: true })
    .click();
  const confirmation = sheet.getByTestId("voice-confirmation");
  await expect(confirmation).toBeVisible();
  const kind = confirmation.getByLabel("Loại giao dịch");
  await expect(kind.locator('option[value="payment"]')).toHaveText(
    "Khách trả nợ",
  );
  await expect(kind.locator('option[value="purchase"]')).toHaveText(
    "Nhập hàng trả sau",
  );
  await kind.selectOption("purchase");
  await expect(kind).toHaveValue("purchase");
  await expect(confirmation.getByLabel("Hạn trả")).toBeVisible();
  await kind.selectOption("payment");
  await expect(kind).toHaveValue("payment");
  await expect(confirmation.getByLabel("Hạn trả")).toHaveCount(0);
  await expect(confirmation).not.toContainText(/Gõ.*85k.*cũng hiểu/i);
  await noOverflow(page);
  await sheet.screenshot({
    path: `${screens}/a1-voice-after-${page.viewportSize()!.width}.png`,
    animations: "disabled",
  });
});

test("A4: day details spell out amounts and lateness, completed receipts disappear", async ({
  page,
}) => {
  let panel = await selectDay(page, today);
  await expect(panel.locator(".ov-day-totals")).toContainText(
    "Khách hẹn trả mình70.000đ",
  );
  await expect(panel.locator(".ov-day-totals")).toContainText(
    "Mình phải trảKhông có",
  );
  await expect(panel.locator(".ov-events li")).toContainText(
    "Quán cơm Bình Dân hẹn trả 70.000đ",
  );
  await expect(panel).toContainText("Đến hạn hôm nay");
  await expect(panel.locator(".ov-ev-amt")).not.toContainText(/[+−]/);
  await panel.screenshot({
    path: `${screens}/a4-after-${page.viewportSize()!.width}.png`,
    animations: "disabled",
  });
  await panel
    .getByRole("button", { name: "Đã nhận tiền từ Quán cơm Bình Dân" })
    .click();
  const sheet = page.getByRole("dialog");
  await expect(
    sheet.getByRole("button", { name: "Khách trả nợ", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("Số tiền", { exact: true }).fill("70k");
  await sheet.getByTestId("entry-save").click();
  await expect(panel.locator(".ov-events li")).toHaveCount(0);
  await expect(panel.locator(".ov-day-totals")).toContainText(
    "Khách hẹn trả mìnhKhông có",
  );
  await expect(panel).toContainText(
    "Ngày này không có khoản thu hay trả cần xử lý.",
  );
  await expect(page.getByRole("status")).toContainText("Đã ghi 70.000đ");
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();

  panel = await selectDay(page, shiftDay(today, -3));
  await expect(panel).toContainText("Quán cà phê Góc Phố hẹn trả 50.000đ");
  await expect(panel).toContainText("Trễ 3 ngày");
  panel = await selectDay(page, shiftDay(today, 3));
  await expect(panel).toContainText(
    "Trả Đại lý nước giải khát Thành Công 600.000đ",
  );
  await expect(panel).toContainText("Còn 3 ngày");
  await expect(
    panel.getByRole("button", {
      name: "Đã trả Đại lý nước giải khát Thành Công",
    }),
  ).toBeVisible();
  await panel.screenshot({
    path: `${screens}/a4-pay-after-${page.viewportSize()!.width}.png`,
    animations: "disabled",
  });
  await noOverflow(page);
});

test("A4: overdue supplier payments say how late and disappear after recording payment", async ({
  page,
}) => {
  await entry(page);
  let sheet = page.getByRole("dialog");
  await sheet
    .getByRole("button", { name: "Nhập hàng trả sau", exact: true })
    .click();
  await sheet
    .getByLabel("Chọn nhà cung cấp")
    .selectOption("00000000-0000-4000-8000-000000000008");
  await sheet.getByLabel("Số tiền", { exact: true }).fill("120k");
  await sheet.getByRole("button", { name: "Chọn ngày", exact: true }).click();
  await sheet
    .getByLabel("Ngày đến hạn", { exact: true })
    .fill(shiftDay(today, -2));
  await sheet.getByTestId("entry-save").click();
  await expect(sheet).toBeHidden();
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  const panel = await selectDay(page, shiftDay(today, -2));
  await expect(panel.locator(".ov-events li")).toContainText(
    "Trả Nhà phân phối mì Sao Mai 120.000đ",
  );
  await expect(panel).toContainText("Trễ 2 ngày");
  await expect(panel.locator(".ov-day-totals")).toContainText(
    "Mình phải trả120.000đ",
  );
  await expect(panel.locator(".ov-day-totals")).toContainText(
    "Khách hẹn trả mìnhKhông có",
  );
  await panel.screenshot({
    path: `${screens}/a4-overdue-after-${page.viewportSize()!.width}.png`,
    animations: "disabled",
  });
  await panel
    .getByRole("button", { name: "Đã trả Nhà phân phối mì Sao Mai" })
    .click();
  sheet = page.getByRole("dialog");
  await expect(
    sheet.getByRole("button", { name: "Đã trả nhà cung cấp", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await sheet.getByLabel("Số tiền", { exact: true }).fill("120k");
  await sheet.getByTestId("entry-save").click();
  await expect(panel.locator(".ov-events li")).toHaveCount(0);
  await expect(panel.locator(".ov-day-totals")).toContainText(
    "Mình phải trảKhông có",
  );
  await expect(panel).toContainText(
    "Ngày này không có khoản thu hay trả cần xử lý.",
  );
  await noOverflow(page);
});
