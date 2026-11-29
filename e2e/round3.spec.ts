import { test, expect } from "@playwright/test";
test("round3 image import, drawer, buying advice and incoming confirmation", async ({
  page,
}, info) => {
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tiền về chờ gạch sổ" }),
  ).toBeVisible();
  const navigate = async (path: string) => {
    await page
      .locator('nav a[href="' + path + '"]:visible')
      .first()
      .click();
  };
  const menu = async () => {
    const m = page.locator(".compact-menu");
    if (await m.isVisible()) await m.locator("summary").click();
  };
  await menu();
  await navigate("/import");
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "book.png",
      mimeType: "image/png",
      buffer: Buffer.from("mock"),
    });
  await expect(
    page.getByRole("button", { name: /Đưa \d+ khoản vào sổ/ }),
  ).toBeVisible();
  await page.screenshot({path:"docs/screens/r3-import-"+info.project.name.replaceAll(" ","-")+".png",fullPage:true});
  await page.getByRole("button", { name: /Đưa \d+ khoản vào sổ/ }).click();
  await expect(page.getByRole("status")).toContainText("Đã đưa");
  await menu();
  await navigate("/cashflow");
  await expect(
    page.getByRole("heading", { name: /Tiền đang có/ }),
  ).toBeVisible();
  await page.screenshot({
    path:
      "docs/screens/r3-cashflow-" +
      info.project.name.replaceAll(" ", "-") +
      ".png",
    fullPage: true,
  });
  await menu();
  await navigate("/ask");
  await page.getByRole("button", { name: "Xem gợi ý", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Chưa nên nhập đủ ngay" }),
  ).toBeVisible();
  await page.screenshot({
    path:
      "docs/screens/r3-ask-" + info.project.name.replaceAll(" ", "-") + ".png",
    fullPage: true,
  });
  await menu();
  await navigate("/so");
  await page
    .getByRole("button", { name: "Giả lập tiền về", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Xác nhận Quán cà phê Góc Phố", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Hoàn tác gạch sổ" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
