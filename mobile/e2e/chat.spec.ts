import { test, expect, type Page } from "@playwright/test";
const errors = new Map<Page, string[]>();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on("pageerror", (e) => errors.get(page)?.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.get(page)?.push(m.text());
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
  errors.delete(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
async function open(p: Page) {
  await p.goto("/");
  await p
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
  await expect(
    p.getByRole("heading", { name: "Hỏi AI", exact: true }),
  ).toBeVisible();
}
async function backChat(p: Page) {
  await p.getByRole("tab", { name: "Hôm nay", exact: true }).click();
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
}
async function shot(p: Page, name: string) {
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(150);
  const bad = await p.locator("[role=button],[role=tab]").evaluateAll((ns) =>
    ns
      .filter((n) => {
        const r = n.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(n).visibility !== "hidden" &&
          (r.width < 43.9 || r.height < 43.9)
        );
      })
      .map((n) => n.getAttribute("aria-label") || n.textContent),
  );
  expect(bad).toEqual([]);
  await expect(p.getByTestId("chat-composer")).toBeInViewport();
  await p.screenshot({
    path: `../docs/screens/iphone-r4-ask${name}.png`,
    animations: "disabled",
  });
  expect(await p.locator("body").innerText()).not.toMatch(
    /nợ|VietQR|Ý tưởng dự thi/iu,
  );
}

test("Hỏi AI: gợi ý, trả lời, link khách/NCC/ngăn kéo, giữ phiên và cuộc hỏi mới", async ({
  page: p,
}) => {
  await open(p);
  await expect(p.getByTestId("chat-prompts").getByRole("button")).toHaveCount(
    4,
  );
  await expect(p.getByLabel("Câu hỏi cho AI")).toHaveJSProperty("value", "");
  expect(
    (await p.getByLabel("Câu hỏi cho AI").boundingBox())!.height,
  ).toBeLessThanOrEqual(56);
  await shot(p, "-empty");
  await p
    .getByRole("button", { name: "Hôm nay nên nhắc khách nào?", exact: true })
    .click();
  await expect(p.getByTestId("chat-answer-1")).toContainText(
    "Quán cà phê Góc Phố: 330.000đ",
  );
  await p
    .getByText("Anh/chị có thể hỏi tiếp", { exact: true })
    .scrollIntoViewIfNeeded();
  await p.getByTestId("chat-list").evaluate((e) => {
    e.scrollTop = 0;
  });
  await shot(p, "-reply");
  await p
    .getByRole("button", { name: "Xem Quán cà phê Góc Phố", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Quán cà phê Góc Phố", exact: true }),
  ).toBeVisible();
  await backChat(p);
  await expect(p.getByTestId("chat-answer-1")).toContainText("330.000đ");
  await p
    .getByRole("button", {
      name: "Tuần này cần trả nhà cung cấp bao nhiêu?",
      exact: true,
    })
    .click();
  await expect(p.getByTestId("chat-answer-2")).toContainText("1.450.000đ");
  await p
    .getByRole("button", {
      name: "Xem Đại lý nước giải khát Thành Công",
      exact: true,
    })
    .click();
  await expect(
    p.getByRole("heading", {
      name: "Đại lý nước giải khát Thành Công",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Ghi đã trả", exact: true }),
  ).toBeVisible();
  await backChat(p);
  await p
    .getByRole("button", { name: "Tháng này tiệm lời bao nhiêu?", exact: true })
    .last()
    .click();
  await expect(p.getByTestId("chat-answer-3")).toContainText("6.300.000đ");
  await p
    .getByRole("button", { name: "Xem số liệu lời lỗ", exact: true })
    .click();
  await expect(
    p.getByRole("heading", { name: "Ngăn kéo ảo", exact: true }),
  ).toBeVisible();
  await backChat(p);
  await p.getByRole("button", { name: "Cuộc hỏi mới", exact: true }).click();
  await expect(p.locator('[data-testid^="chat-turn-"]')).toHaveCount(0);
  await expect(p.getByTestId("chat-prompts")).toBeVisible();
});

test("câu nhập hàng có kết luận, 14 ngày và trả sau trong bong bóng; ô nhập luôn ở dưới", async ({
  page: p,
}) => {
  await open(p);
  await p
    .getByLabel("Câu hỏi cho AI")
    .fill("Nhập thêm 8 triệu bánh kẹo Tết được không?");
  await p.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
  await expect(p.getByTestId("chat-buy-card")).toBeVisible();
  await p
    .getByText("Chưa nên nhập đủ 8.000.000đ ngay", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "-buy");
  await p
    .getByText("Dòng tiền 14 ngày tới", { exact: true })
    .scrollIntoViewIfNeeded();
  await shot(p, "-cashflow");
  await p
    .getByRole("button", { name: "Tìm hiểu thêm", exact: true })
    .click();
  await p.getByRole("button", { name: "Xem thông tin sản phẩm", exact: true }).click();
  await expect(p.getByRole("heading", { name: "Ví Trả Sau", exact: true })).toBeVisible();
  await expect(p.getByText("5.000.000đ", { exact: true })).toBeVisible();
  await p.getByRole("button", { name: "Để sau", exact: true }).click();
  await expect(
    p.getByRole("heading", { name: "Hỏi AI", exact: true }),
  ).toBeVisible();
  await p.getByRole("button", { name: "Nhập từ ảnh", exact: true }).click();
  await expect(
    p.getByRole("heading", { name: "Chụp sổ cũ", exact: true }),
  ).toBeVisible();
  await backChat(p);
  await p.setViewportSize({ width: 390, height: 600 });
  await expect(p.getByLabel("Câu hỏi cho AI")).toBeInViewport();
  await p
    .getByLabel("Câu hỏi cho AI")
    .fill("Tiền trong ngăn kéo còn bao nhiêu?");
  await p.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
  await expect(p.getByTestId("chat-answer-2")).toContainText("4.200.000đ");
  const boxes = await p.evaluate(() => {
    const c = document
      .querySelector('[data-testid="chat-composer"]')!
      .getBoundingClientRect();
    const tabs = document
      .querySelector('[role="tablist"]')!
      .getBoundingClientRect();
    return { composerBottom: c.bottom, tabsTop: tabs.top };
  });
  expect(boxes.composerBottom).toBeLessThanOrEqual(boxes.tabsTop + 1);
  await p.getByRole("button", { name: "Cuộc hỏi mới", exact: true }).click();
  await expect(p.locator('[data-testid^="chat-turn-"]')).toHaveCount(0);
});

test("viewer cũng hỏi bằng giọng nói; không hiện link nhập sổ và không tạo giao dịch", async ({
  page: p,
}) => {
  await p.goto("/");
  await p
    .getByRole("button", { name: "Vào sổ bằng mã mời →", exact: true })
    .click();
  await p.getByLabel("Mã mời 6 chữ số").fill("135790");
  await p.getByRole("button", { name: "Vào sổ", exact: true }).click();
  await p.getByRole("button", { name: "Đóng thông báo", exact: true }).click();
  await p.getByRole("button", { name: "Hỏi AI →", exact: true }).click();
  await p
    .getByRole("button", { name: "Hỏi bằng giọng nói", exact: true })
    .click();
  await expect(p.getByText("Đang nghe…", { exact: true })).toBeVisible();
  await p.getByRole("button", { name: "Nói xong · Hỏi", exact: true }).click();
  await expect(p.getByTestId("chat-buy-card")).toBeVisible();
  await expect(
    p.getByRole("button", { name: "Nhập từ ảnh", exact: true }),
  ).toHaveCount(0);
  await p.getByRole("tab", { name: "Khách", exact: true }).click();
  await expect(p.getByTestId("summary-amount")).toHaveText("730.000đ");
  // Viewers still get the AI assistant tab (to ask), but no voice/scan entry.
  await p.getByRole("tab", { name: "Trợ lý AI", exact: true }).click();
  await expect(
    p.getByRole("button", { name: "Bắt đầu nói", exact: true }),
  ).toHaveCount(0);
  await expect(
    p.getByRole("button", { name: "Chụp sổ cũ", exact: true }),
  ).toHaveCount(0);
});

// Web checks focus behaviour; native keyboard geometry is verified on device.
test("đóng bàn phím khi gửi và khi chạm nền hội thoại", async ({ page: p }) => {
  await open(p);
  const input = p.getByLabel("Câu hỏi cho AI");
  await input.fill("Tiền trong ngăn kéo còn bao nhiêu?");
  await expect(input).toBeFocused();
  await p.getByRole("button", { name: "Gửi câu hỏi", exact: true }).click();
  await expect(input).not.toBeFocused();
  await expect(p.getByTestId("chat-answer-1")).toBeVisible();
  await input.fill("Câu tiếp theo");
  await expect(input).toBeFocused();
  await p.getByRole("heading", { name: "Hỏi AI", exact: true }).click();
  await expect(input).not.toBeFocused();
  await expect(input).toHaveValue("Câu tiếp theo");
});
