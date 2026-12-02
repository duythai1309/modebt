import { expect, test, type Page } from "@playwright/test";

async function send(page: Page, text: string) {
  await page
    .getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" })
    .fill(text);
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
}

async function checkTouchTargets(page: Page) {
  const small = await page
    .locator('[role="button"], [role="radio"]')
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.getClientRects().length)
        .flatMap((n) => {
          const r = n.getBoundingClientRect();
          return r.width < 44 || r.height < 44
            ? [
                {
                  label: n.getAttribute("aria-label") ?? n.textContent,
                  width: r.width,
                  height: r.height,
                },
              ]
            : [];
        }),
    );
  expect(small).toEqual([]);
  await expect(page.locator("body")).not.toContainText(/nợ/iu);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("AI records and undoes payment, selects purchase date, creates unknown customer and lists due promises", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }),
  ).toHaveCount(0);
  await checkTouchTargets(page);

  await send(page, "Quán cơm Bình Dân trả 70 nghìn");
  const cards = page.locator('[data-testid^="action-"]');
  const payment = cards.first();
  await expect(payment).toContainText("Quán cơm Bình Dân");
  await checkTouchTargets(page);
  await payment.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(payment).toContainText("Đã ghi 70.000đ");
  await payment.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await expect(payment).toContainText("Đã huỷ");
  await expect(payment.getByRole("button", { name: "Hoàn tác" })).toHaveCount(
    0,
  );

  await send(
    page,
    "Nhập của Đại lý nước giải khát Thành Công 600 nghìn, hạn 15 ngày",
  );
  const purchase = cards.nth(1);
  await expect(
    purchase.getByRole("button", { name: "+15 ngày", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await checkTouchTargets(page);
  await purchase.getByRole("button", { name: "Huỷ", exact: true }).click();

  await send(page, "Anh Tuấn mua chịu 50 nghìn, hẹn thứ 6 trả");
  const unknown = cards.nth(2);
  const create = unknown.getByRole("radio", {
    name: "Tạo mới Anh Tuấn",
    exact: true,
  });
  await expect(create).toHaveAttribute("aria-checked", "true");
  await expect(unknown).toContainText("50.000đ");
  await checkTouchTargets(page);
  await create.click();
  await unknown.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(unknown).toContainText("Đã ghi 50.000đ · Anh Tuấn.");
  await expect(unknown.getByRole("button", { name: "Hoàn tác" })).toBeVisible();

  await send(page, "Hôm nay ai hẹn trả?");
  const answer = page.getByTestId("ai-reply").last();
  await expect(answer).toContainText("Khách hẹn trả hôm nay");
  await expect(answer).toContainText("Quán cơm Bình Dân");
  await expect(answer).toContainText("70.000đ");
  await checkTouchTargets(page);
  expect(errors).toEqual([]);
});

test("AI photo picker uploads an image, previews the document and confirms the supplier purchase", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Gửi ảnh hoá đơn hoặc trang sổ", exact: true })
    .click();
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Chọn ảnh có sẵn", exact: true })
    .click();
  await (await chooser).setFiles("../eval/data/ocr/synthetic-001.jpg");
  await expect(
    page.getByLabel("Ảnh bạn đã gửi", { exact: true }),
  ).toBeVisible();
  const document = page.getByTestId("document-card");
  await expect(document).toContainText("Hoá đơn GTGT");
  await expect(document).toContainText("0000123");
  await expect(document).toContainText("600.000đ");
  await expect(page.getByTestId("document-checks")).toContainText(
    "Số tiền bằng chữ",
  );
  const action = page.locator('[data-testid^="action-"]').last();
  await expect(action).toContainText("Đại lý nước giải khát Thành Công");
  await expect(
    action.getByRole("button", { name: "Xác nhận", exact: true }),
  ).toBeEnabled();
  await expect(action).not.toContainText("Đã ghi");
  await action.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(action).toContainText("Đã ghi 600.000đ");
  await expect(
    action.getByRole("button", { name: "Hoàn tác", exact: true }),
  ).toBeVisible();
  await checkTouchTargets(page);
  expect(errors).toEqual([]);
});
