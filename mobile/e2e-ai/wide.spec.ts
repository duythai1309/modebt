import { expect, test } from "@playwright/test";

test("Trợ lý AI trên máy tính: thanh bên như bản web, cột chat rộng, câu hỏi gợi ý", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const side = page.getByTestId("ai-web-sidebar");
  await expect(side).toBeVisible();
  for (const label of [
    "Trợ lý AI",
    "Tổng quan",
    "Khách hàng",
    "Nhà cung cấp",
    "Cài đặt",
  ])
    await expect(
      side.getByRole("link", { name: label, exact: true }),
    ).toBeVisible();
  await expect(page.getByRole("button", { name: "Mở menu" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Trợ lý AI" })).toBeVisible();
  await expect(page.getByTestId("feature-remind")).toBeVisible();
  await expect(page.getByTestId("feature-due")).toBeVisible();
  const chat = (await page.getByTestId("ai-conversation").boundingBox())!;
  expect(chat.width).toBeGreaterThan(800);
  await page.getByTestId("feature-remind").click();
  await expect(page.getByTestId("ai-conversation")).toContainText(
    "Hôm nay nên nhắc ai trả tiền?",
  );
  await expect(side).toContainText("Đã hỏi trong cuộc này");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("Trợ lý AI trên điện thoại vẫn giữ menu ☰, không có thanh bên", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("ai-web-sidebar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mở menu" })).toBeVisible();
  await expect(page.getByTestId("feature-remind")).toHaveCount(0);
});
