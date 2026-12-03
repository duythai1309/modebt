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
  // /ask không còn trên menu (trang chính là Trợ lý AI): mở bằng router, giữ dữ liệu mẫu.
  await page.evaluate(() =>
    (
      window as unknown as { next: { router: { push(u: string): void } } }
    ).next.router.push("/ask"),
  );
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
  // Paying a supplier reduces the reserve and leaves a qualifying idle balance.
  await go("/suppliers");
  await page
    .getByRole("button", { name: "Ghi là đã trả tiền", exact: true })
    .click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Số tiền", { exact: true }).fill("1200000");
  await sheet.getByTestId("entry-save").click();
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  // /ask không còn trên menu (trang chính là Trợ lý AI): mở bằng router, giữ dữ liệu mẫu.
  await page.evaluate(() =>
    (
      window as unknown as { next: { router: { push(u: string): void } } }
    ).next.router.push("/ask"),
  );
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
  ).toContainText("1.900.000đ");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
