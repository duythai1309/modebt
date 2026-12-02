import { expect, test, type Page } from "@playwright/test";

/** Mọi nút ≥ 44px, không chữ "nợ", không tràn ngang. */
async function basics(page: Page) {
  const small = await page.locator('[role="button"]').evaluateAll((nodes) =>
    nodes
      .filter((n) => n.getClientRects().length)
      .flatMap((n) => {
        const r = n.getBoundingClientRect();
        return r.width < 44 || r.height < 44
          ? [
              `${n.getAttribute("aria-label") ?? n.textContent} ${r.width}x${r.height}`,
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

test("Modebt AI: màn trống gọn, ngăn kéo, menu +, ô soạn đổi mic ↔ gửi", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  // Màn trống: lời chào theo giờ + gợi ý, không có "Nhắc …"
  await expect(
    page.getByText(/^Chào buổi (sáng|trưa|chiều|tối)/),
  ).toBeVisible();
  for (const q of [
    "Hôm nay cần thu ai?",
    "Ghi: chị Lan mua chịu 200k",
    "Chụp hoá đơn nhập hàng",
    "Tuần này lời bao nhiêu?",
  ])
    await expect(
      page.getByRole("button", { name: q, exact: true }),
    ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Nhắc/ })).toHaveCount(0);
  await basics(page);

  // Thanh trên: menu + cuộc trò chuyện mới
  await page.getByRole("button", { name: "Mở menu", exact: true }).click();
  const drawer = page.getByTestId("ai-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("Cuộc trò chuyện mới");
  await expect(drawer).toContainText("Chưa thu");
  await basics(page);
  await page.getByRole("button", { name: "Đóng menu" }).first().click();
  await expect(drawer).toBeHidden();

  // Menu "+"
  await page.getByRole("button", { name: "Thêm ảnh", exact: true }).click();
  await expect(page.getByTestId("image-menu")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chụp ảnh", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chọn ảnh có sẵn", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("image-menu")).toBeHidden();

  // Ô soạn: không có chữ → micro; có chữ → nút gửi
  const box = page.getByRole("textbox", { name: "Nhập yêu cầu cho trợ lý" });
  await expect(box).toHaveAttribute("placeholder", "Hỏi hoặc ghi sổ bằng lời…");
  await expect(
    page.getByRole("button", { name: "Nói với trợ lý", exact: true }),
  ).toBeVisible();
  await box.fill("Hôm nay ai hẹn trả?");
  await expect(
    page.getByRole("button", { name: "Nói với trợ lý", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  const reply = page.getByTestId("ai-reply").last();
  await expect(reply).toContainText("Khách hẹn trả hôm nay");
  await basics(page);

  // Ngăn kéo liệt kê câu đã hỏi; Cuộc trò chuyện mới đưa về màn trống
  await page.getByRole("button", { name: "Mở menu", exact: true }).click();
  await expect(drawer).toContainText("Hôm nay ai hẹn trả?");
  await drawer
    .getByRole("button", { name: "Cuộc trò chuyện mới", exact: true })
    .click();
  await expect(page.getByTestId("ai-reply")).toHaveCount(0);
  await expect(page.getByText(/^Chào buổi/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Modebt AI trên máy tính: cột nội dung giữa ~720px", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto("/");
  const composer = page.getByTestId("composer");
  await expect(composer).toBeVisible();
  const b = (await composer.boundingBox())!;
  expect(b.width).toBeLessThanOrEqual(720);
  expect(Math.abs(b.x + b.width / 2 - 640)).toBeLessThan(4);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
