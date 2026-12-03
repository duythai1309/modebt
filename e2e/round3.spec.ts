import { test, expect } from "@playwright/test";
test("round3 buying advice remains available from the simpler overview", async ({
  page,
}, info) => {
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
  await navigate("/ask");
  await page
    .getByRole("button", { name: "Hôm nay nên nhắc khách nào?", exact: true })
    .click();
  await expect(page.getByRole("article", { name: "AI trả lời" })).toContainText(
    "Quán cà phê Góc Phố",
  );
  await page.screenshot({
    path: "docs/screens/r4-ask-" + page.viewportSize()!.width + ".png",
    fullPage: true,
  });
  await page
    .getByLabel("Câu hỏi của anh/chị")
    .fill("Nhập thêm 8 triệu bánh kẹo Tết được không?");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Chưa nên nhập đủ ngay" }),
  ).toBeVisible();
  await page.screenshot({
    path:
      "docs/screens/r3-ask-" + info.project.name.replaceAll(" ", "-") + ".png",
    fullPage: true,
  });
  await expect(page.locator(".r4-buy-card .r3-chart-day")).toHaveCount(14);
  await page.getByRole("button", { name: "Cuộc hỏi mới", exact: true }).click();
  await expect(page.getByRole("article", { name: "AI trả lời" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", {
      name: "Tháng này tiệm lời bao nhiêu?",
      exact: true,
    }),
  ).toBeVisible();
  await menu();
  await navigate("/so");
  await expect(page.locator("details#incoming")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Hôm nay nên làm gì?" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
