import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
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
  await expect(page.getByTestId("total-receivable")).toBeVisible();
  await page.evaluate(() =>
    (
      window as unknown as { next: { router: { push(p: string): void } } }
    ).next.router.push("/reports"),
  );
  await page.waitForURL("**/reports");
});

/** Ngày có sự kiện: ô trên biểu đồ (màn rộng) hoặc chip ngày (điện thoại). */
const days = (page: Page, mobile: boolean) =>
  page
    .locator(mobile ? ".rp-day-chip" : ".rp-day-hit")
    .filter({ visible: true });

test("Báo cáo: bấm ngày có thu/trả mở chi tiết, Esc / bấm ngoài để đóng", async ({
  page,
}, info) => {
  const mobile = info.project.name === "SME Mobile";
  const trigger = days(page, mobile).first();
  const chip = page.locator(".rp-day-chip").filter({ visible: true }).first();
  await expect(trigger).toBeVisible();
  // Chỉ ngày có sự kiện mới có điểm bấm
  const hitDates = await page
    .locator(".rp-day-hit")
    .evaluateAll((es) => es.map((e) => e.getAttribute("data-testid")));
  const rows = await page
    .locator(".rp-day-chip")
    .evaluateAll((es) => es.map((e) => e.getAttribute("data-testid")));
  expect(hitDates.length).toBe(rows.length);
  expect(hitDates.length).toBeLessThan(30);

  await trigger.click();
  const dialog = page.getByRole("dialog", { name: /^Các khoản ngày/ });
  await expect(dialog).toBeVisible();
  const item = dialog.locator("li").first();
  await expect(item.getByRole("link")).toHaveAttribute(
    "href",
    /^\/(customers|suppliers)\//,
  );
  await expect(item).toContainText(/Hẹn trả|Đến hạn|Quá hạn|Quá hẹn/);
  await expect(
    item.getByRole("button", { name: /^(Nhận tiền từ|Đã trả) / }),
  ).toBeVisible();
  // Mọi nút / link trong popover ≥ 44px
  const small = await dialog
    .locator("button, a")
    .evaluateAll(
      (es) => es.filter((e) => e.getBoundingClientRect().height < 44).length,
    );
  expect(small).toBe(0);
  if (mobile) {
    // bottom sheet sát đáy màn
    const box = (await dialog.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(page.viewportSize()!.height);
  }
  // Focus nằm trong hộp
  for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest("[data-testid=day-popover]"),
    ),
  ).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  // Focus quay về chip ngày (lối bàn phím)
  await expect(chip).toBeFocused();

  // Bấm ra ngoài cũng đóng
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(dialog).toBeHidden();
});

test("Báo cáo: nút trong popover mở sổ ghi đúng đối tác", async ({
  page,
}, info) => {
  const mobile = info.project.name === "SME Mobile";
  await days(page, mobile).nth(1).click();
  const dialog = page.getByRole("dialog", { name: /^Các khoản ngày/ });
  const act = dialog
    .getByRole("button", { name: /^(Nhận tiền từ|Đã trả) / })
    .first();
  const label = (await act.getAttribute("aria-label"))!;
  await act.click();
  await expect(dialog).toBeHidden();
  const name = label.replace(/^(Nhận tiền từ|Đã trả) /, "");
  const sheet = page.getByRole("dialog").filter({ visible: true });
  await expect(sheet.locator("select option:checked")).toContainText([name]);
});
