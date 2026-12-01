import { test, expect, type Page } from "@playwright/test";
const now = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date());
async function shot(p: Page, name: string) {
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  expect(await p.locator("body").innerText()).not.toMatch(/nợ/iu);
  const small = await p
    .locator('[role="button"],[role="tab"]')
    .evaluateAll((ns) =>
      ns
        .filter((n) => {
          const r = n.getBoundingClientRect();
          return (
            r.width > 0 && r.height > 0 && (r.width < 43.9 || r.height < 43.9)
          );
        })
        .map((n) => n.getAttribute("aria-label") || n.textContent),
    );
  expect(small).toEqual([]);
  await p.screenshot({
    path: `../docs/screens/iphone-r6-${name}.png`,
    animations: "disabled",
  });
}
test("dashboard 4 số, tabs thu/trả, tháng/ngày/lịch trình, lọc và mở khoản nhanh", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  await p
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    p.getByTestId("dashboard-metrics").getByRole("button"),
  ).toHaveCount(4);
  await shot(p, "dashboard");
  // The home "Sắp tới" section shows 7 days by default; lists and month sit in tabs.
  await expect(p.getByTestId("week-strip")).toBeVisible();
  await p.getByRole("tab", { name: "Thu · Trả", exact: true }).click();
  const lists = p.getByTestId("due-lists");
  await lists.getByRole("tab", { name: "Cần trả", exact: true }).click();
  await expect(
    lists.getByRole("button", { name: "Đã trả", exact: true }).first(),
  ).toBeVisible();
  await lists.getByRole("tab", { name: "Cần thu", exact: true }).click();
  await expect(
    lists.getByText("Chưa hẹn ngày", { exact: true }).first(),
  ).toBeVisible();
  await p.getByRole("tab", { name: "Lịch tháng", exact: true }).click();
  await p.getByTestId("calendar-grid").scrollIntoViewIfNeeded();
  await expect(
    p.locator('[data-testid^="dot-"][data-testid$="#15803D"]').first(),
  ).toBeVisible();
  await expect(
    p.locator('[data-testid^="dot-"][data-testid$="#B54708"]').first(),
  ).toBeVisible();
  await p.getByText(/^Tháng \d+, \d{4}$/).evaluate(el => el.scrollIntoView({ block: "start" }));
  await shot(p, "month");
  await p.getByTestId(`calendar-day-${now}`).click();
  await expect(
    p.getByText("Thu 70.000đ · Trả 0đ", { exact: true }),
  ).toBeVisible();
  await shot(p, "day");
  await p
    .getByRole("button", { name: "Nhận tiền", exact: true })
    .last()
    .click();
  await expect(p.getByLabel("Số tiền (đồng)", { exact: true })).toHaveValue(
    "70000",
  );
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
  await p.getByRole("tab", { name: "Lịch tháng", exact: true }).click();
  await p.getByRole("button", { name: "Tháng sau", exact: true }).click();
  await expect(p.getByTestId("calendar-grid")).toBeVisible();
  await p.getByRole("button", { name: "Tháng trước", exact: true }).click();
  await p.getByRole("button", { name: "Chỉ trả", exact: true }).click();
  await expect(
    p.locator('[data-testid^="dot-"][data-testid$="#15803D"]'),
  ).toHaveCount(0);
  await p.getByRole("button", { name: "Tất cả", exact: true }).click();
  await p.getByRole("button", { name: "Lịch trình", exact: true }).click();
  await expect(p.getByText("Quá hạn", { exact: true })).toBeVisible();
  await shot(p, "agenda");
  await p
    .getByRole("button", { name: "Lịch trình", exact: true })
    .scrollIntoViewIfNeeded();
  await p.setViewportSize({ width: 1440, height: 900 });
  await shot(p, "wide");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
  await p
    .getByRole("button", { name: "Xem thêm trong sổ", exact: true })
    .click();
  await p
    .getByRole("button", { name: "Lịch trả nhà cung cấp →", exact: true })
    .click();
  await expect(p.getByText("7 ngày tới", { exact: true })).toBeVisible();
  await p.getByText("Quá hạn", { exact: true }).evaluate(el => el.scrollIntoView({ block: "start" }));
  await shot(p, "due-alerts");
  expect(errors).toEqual([]);
});
