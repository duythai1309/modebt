import { expect, test } from "@playwright/test";

test("AI hỏi lại chiều tiền bằng lựa chọn bấm được, chạm là ra đề xuất", async ({
  page,
}) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" });
  await box.fill("Nợ Thanh Thu 200k");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  const choices = page.getByTestId("ai-choices").last();
  await expect(choices).toBeVisible();
  await expect(page.getByTestId("ai-reply").last()).toContainText(
    "bên nào chưa thanh toán",
  );
  await choices
    .getByRole("button", { name: /Ghi Thanh Thu mua chịu 200\.000/ })
    .click();
  await expect(
    page.getByText(/Ghi Thanh Thu mua chịu 200\.000/).last(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Xác nhận/ }).last(),
  ).toBeVisible();
});
