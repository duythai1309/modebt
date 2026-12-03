import { expect, test, type Page } from "@playwright/test";

const box = (page: Page) =>
  page.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" });
const userTurns = (page: Page) =>
  page.getByTestId("ai-conversation").getByTestId("ai-user-turn");

async function enter(
  page: Page,
  init: { isComposing?: boolean; keyCode?: number },
) {
  await box(page).evaluate((el, i) => {
    const ev = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
      ...i,
    });
    if (i.keyCode)
      Object.defineProperty(ev, "keyCode", { get: () => i.keyCode });
    el.dispatchEvent(ev);
  }, init);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(box(page)).toBeVisible();
});

test("Enter dùng để chốt chữ của bộ gõ tiếng Việt không gửi tin (Chrome: isComposing)", async ({
  page,
}) => {
  await box(page).fill("Hôm nay ai hẹn trả");
  await enter(page, { isComposing: true });
  await expect(userTurns(page)).toHaveCount(0);
  await expect(box(page)).toHaveValue("Hôm nay ai hẹn trả");
  // Bộ gõ chốt chữ cuối, Enter thật mới gửi — gửi đủ câu, ô trống.
  await box(page).fill("Hôm nay ai hẹn trả tiền?");
  await box(page).press("Enter");
  await expect(userTurns(page)).toHaveCount(1);
  await expect(userTurns(page).first()).toHaveText("Hôm nay ai hẹn trả tiền?");
  await expect(box(page)).toHaveValue("");
});

test("Safari báo Enter của bộ gõ bằng keyCode 229: cũng không gửi", async ({
  page,
}) => {
  await box(page).fill("Ai còn nợ");
  await enter(page, { keyCode: 229 });
  await expect(userTurns(page)).toHaveCount(0);
  await expect(box(page)).toHaveValue("Ai còn nợ");
});

test("Enter bấm 2 lần liền, hoặc Enter rồi bấm nút Gửi: chỉ 1 tin", async ({
  page,
}) => {
  await box(page).fill("Tuần này tiệm phải trả ai?");
  await box(page).evaluate((el) => {
    for (let i = 0; i < 2; i++)
      el.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
        }),
      );
  });
  await expect(userTurns(page)).toHaveCount(1);
  await expect(box(page)).toHaveValue("");
  await page.waitForTimeout(500);
  await expect(userTurns(page)).toHaveCount(1);
});

test("Enter không chèn dòng trống vào ô sau khi gửi", async ({ page }) => {
  await box(page).fill("Hôm nay nên nhắc ai trả tiền?");
  await box(page).press("Enter");
  await expect(userTurns(page)).toHaveCount(1);
  await expect(box(page)).toHaveValue("");
});
