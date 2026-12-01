import { test, expect } from "@playwright/test";
test("MoMo offers retain buying context, show terms and dismiss only the chosen card", async ({
  page,
}) => {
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
  // "Tiền về chờ gạch sổ" is collapsed on the overview; open it first.
  await page.locator("details#incoming > summary").click();
  await expect(
    page.getByRole("heading", { name: "Tiền về chờ gạch sổ" }),
  ).toBeVisible();
  async function go(path: string) {
    const menu = page.locator(".compact-menu");
    if (
      (await menu.isVisible()) &&
      !(await menu.evaluate((e) => (e as HTMLDetailsElement).open))
    )
      await menu.locator("summary").click();
    await page
      .locator('nav a[href="' + path + '"]:visible')
      .first()
      .click();
  }
  await go("/ask");
  await page
    .getByRole("button", {
      name: "Nhập thêm 8 triệu bánh kẹo Tết được không?",
      exact: true,
    })
    .click();
  const offer = page.getByRole("region", { name: "Gợi ý Ví Trả Sau" }).last();
  await expect(offer).toContainText("5.000.000đ");
  await offer
    .getByRole("button", { name: "Tìm hiểu thêm", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Điều kiện do MoMo và đối tác quyết định",
  );
  await page.getByRole("button", { name: "Đã hiểu", exact: true }).click();
  await page
    .getByLabel("Câu hỏi của anh/chị")
    .fill("Nếu tôi vẫn muốn nhập hàng thì sao");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Gợi ý Ví Trả Sau" }),
  ).toHaveCount(2);
  await expect(offer).toContainText("5.000.000đ");
  await offer.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "docs/screens/r5-ask-" + page.viewportSize()!.width + ".png",
    fullPage: true,
  });
  // "Để sau" hides only the card that was dismissed; the other answer keeps its card.
  await offer.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Gợi ý Ví Trả Sau" }),
  ).toHaveCount(1);
  await go("/reports");
  await page.getByText("Cập nhật tiền đang có", { exact: true }).click();
  const cash = page
    .locator(".rp-drawer .r3-money-input input[type=text]")
    .first();
  await cash.fill("3.600.000");
  await page
    .getByRole("button", { name: "Lưu tiền đang có", exact: true })
    .click();
  await expect(page.getByTestId("kpi-cash")).toHaveText("6.000.000đ");
  const savings = page.getByRole("region", { name: "Gợi ý Túi Thần Tài" });
  await expect(savings).toContainText("2.100.000đ");
  await savings.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "docs/screens/r5-cashflow-" + page.viewportSize()!.width + ".png",
    fullPage: true,
  });
  await go("/ask");
  await page
    .getByLabel("Câu hỏi của anh/chị")
    .fill("Nhập thêm 8 triệu bánh kẹo Tết được không?");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(page.getByRole("article", { name: "AI trả lời" })).toHaveCount(
    3,
  );
  // A new answer suggests the product again even after an earlier card was dismissed.
  await expect(
    page.getByRole("region", { name: "Gợi ý Ví Trả Sau" }),
  ).toHaveCount(2);
  await page
    .getByLabel("Câu hỏi của anh/chị")
    .fill("Tiền dư trong ngăn kéo nên làm gì?");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Gợi ý Túi Thần Tài" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
