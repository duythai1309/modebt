import { expect, test, type Page } from "@playwright/test";

const box = (page: Page) =>
  page.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" });

async function ask(page: Page, delayMs: number, suggestions?: string[]) {
  await page.addInitScript(
    ([d, s]) => {
      const w = window as unknown as Record<string, unknown>;
      w.__modebtMockAgentDelayMs = d;
      if (s) w.__modebtMockSuggestions = s;
    },
    [delayMs, suggestions ?? null] as const,
  );
  await page.goto("/");
  await expect(box(page)).toBeVisible();
  await box(page).fill("Hôm nay ai hẹn trả?");
  await box(page).press("Enter");
}

test("đang nghĩ kiểu Moni: avatar + ✦ + 3 chấm → câu chờ gõ dần → câu chờ lâu", async ({
  page,
}) => {
  await ask(page, 8000);
  const thinking = page.getByTestId("ai-thinking");
  await expect(thinking).toBeVisible();
  await expect(thinking).toHaveAttribute("aria-label", "Trợ lý đang xem sổ");
  await expect(page.getByTestId("ai-thinking-avatar")).toBeVisible();
  await expect(page.getByTestId("ai-thinking-sparkle")).toHaveText("✦");
  await expect(page.getByTestId("ai-thinking-dots")).toBeVisible();

  // Ô soạn khi đang chờ: placeholder + icon sparkles, nút nói mờ và khoá.
  await expect(box(page)).toHaveAttribute("placeholder", "Đang xử lý...");
  await expect(page.getByTestId("composer-busy-icon")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Nói với trợ lý" }),
  ).toBeDisabled();

  // ~1.5 s: 3 chấm đổi thành chữ, gõ dần tới "xíu nha...".
  const text = page.getByTestId("ai-thinking-text");
  await expect(text).toBeVisible({ timeout: 3000 });
  await expect(page.getByTestId("ai-thinking-dots")).toHaveCount(0);
  await expect(text).toHaveText(/chờ .+ xíu nha\.\.\.$/, { timeout: 3000 });

  // >6 s: đổi câu nhẹ nhàng.
  await expect(text).toHaveText("Mình đang xem sổ kỹ chút nha...", {
    timeout: 6000,
  });

  // Trả lời xong: hết chờ, ô soạn trở lại bình thường.
  await expect(page.getByTestId("ai-reply").last()).toBeVisible({
    timeout: 8000,
  });
  await expect(thinking).toHaveCount(0);
  await expect(box(page)).toHaveAttribute(
    "placeholder",
    "Hỏi hoặc ghi sổ bằng lời…",
  );
  await expect(page.getByTestId("composer-busy-icon")).toHaveCount(0);
});

test("giảm chuyển động: chữ chờ hiện trọn câu, không gõ dần", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ask(page, 4000);
  const text = page.getByTestId("ai-thinking-text");
  await expect(text).toBeVisible({ timeout: 3000 });
  // Hiện ngay đủ câu (không phải từng từ).
  await expect(text).toHaveText(/chờ .+ xíu nha\.\.\.$/, { timeout: 200 });
});

test("gợi ý hỏi tiếp dạng pill canh phải, bấm là hỏi luôn", async ({
  page,
}) => {
  await ask(page, 0, ["Xem tuần này cần trả", "Ai sắp tới hạn?"]);
  const pills = page.getByTestId("ai-suggestion");
  await expect(pills).toHaveCount(2);
  const pill = await pills.first().boundingBox();
  const vw = page.viewportSize()!.width;
  expect(pill!.x + pill!.width).toBeGreaterThan(vw - 40);
  await pills.nth(1).click();
  await expect(
    page.getByTestId("ai-conversation").getByTestId("ai-user-turn").last(),
  ).toHaveText("Ai sắp tới hạn?");
});
