import { test, expect, type Page } from "@playwright/test";

const browserErrors = new Map<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() => {
    const style = document.createElement("style");
    style.textContent = "nextjs-portal{display:none!important}";
    document.addEventListener("DOMContentLoaded", () =>
      document.head.appendChild(style),
    );
  });
});
test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page)).toEqual([]);
  browserErrors.delete(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

async function demo(page: Page) {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Bán hàng quen/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tạp hóa Cô Ba" }),
  ).toBeVisible();
}
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const smallTargets=await page.locator('a,button,summary').evaluateAll(nodes=>nodes.filter(node=>{
    const box=node.getBoundingClientRect();
    return box.width>0&&box.height>0&&getComputedStyle(node).visibility!=='hidden'&&(box.width<44||box.height<44);
  }).map(node=>node.getAttribute('aria-label')||node.textContent?.trim()));
  expect(smallTargets).toEqual([]);
  await page.screenshot({
    path: `docs/screens/${name}.png`,
    animations: "disabled",
    style: "* { content-visibility: visible !important; } .chat-preview { transform: translateZ(0) !important; }",
  });
}
async function closeToast(page: Page) {
  const button = page.getByRole("button", {
    name: "Đóng thông báo",
    exact: true,
  });
  if (await button.isVisible()) await button.click();
}

test("màn chào → dữ liệu mẫu → ghi nợ → nhận tiền → nhắc → sổ công khai", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Bán hàng quen/ }),
  ).toBeVisible();
  await shot(page, "welcome-360");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("home-total")).toHaveText("2.320.000đ");
  await shot(page, "home-mobile");
  await page.getByRole('navigation').getByRole('link',{name:'Khách hàng',exact:true}).click();
  await shot(page,'customers-360');
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.getByRole("button", { name: "Ẩn số tiền", exact: true }).click();
  await expect(page.getByTestId("home-total")).toHaveText("••••••");
  await page.getByRole("button", { name: "Hiện số tiền", exact: true }).click();
  await page.getByRole("button", { name: "Ghi nợ", exact: true }).click();
  await page
    .getByLabel("Chọn khách", { exact: true })
    .selectOption({ label: "Chị Lan · 185.000đ" });
  await page.getByRole("button", { name: "Nhập 5", exact: true }).click();
  await page.getByRole("button", { name: "Nhập 0", exact: true }).click();
  await page.getByRole("button", { name: "Nhập 000", exact: true }).click();
  await expect(page.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "50.000",
  );
  await shot(page, "entry-360");
  await page.getByRole("button", { name: "Lưu ghi nợ", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã ghi 50.000đ");
  await expect(page.getByTestId("home-total")).toHaveText("2.370.000đ");
  await closeToast(page);
  await page.getByRole("link").filter({ hasText: "Chị Lan" }).click();
  await expect(page.getByTestId("balance")).toHaveText("235.000đ");
  await page.getByRole("button", { name: "Nhận tiền", exact: true }).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("20000");
  await page
    .getByRole("button", { name: "Lưu nhận tiền", exact: true })
    .click();
  await expect(page.getByTestId("balance")).toHaveText("215.000đ");
  await closeToast(page);
  await shot(page, "customer-mobile");
  await page.getByRole("link", { name: "Nhắc", exact: true }).click();
  await page.getByRole("button", { name: "Rõ ràng", exact: true }).click();
  await expect(page.getByLabel("Lời nhắc", { exact: true })).toHaveValue(
    /215\.000đ/,
  );
  await shot(page, "reminder-mobile");
  await page.getByRole("button", { name: "Sao chép", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Đã sao chép lời nhắc");
  await page.getByRole("link", { name: "← Về sổ khách", exact: true }).click();
  await page.getByRole("button", { name: "Lấy link xem sổ" }).click();
  await page.getByRole("link", { name: /http.*\/s\/demo/ }).click();
  await expect(
    page.getByRole("img", { name: "Mã VietQR thanh toán" }),
  ).toBeVisible();
  await shot(page, "statement-mobile");
  await page
    .getByRole("button", { name: "Sao chép số tài khoản", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Đã chép số tài khoản");
  await shot(page, "statement-account-360");
  await expect(page.getByRole("navigation")).toHaveCount(0);
});

test("bắt đầu sổ mới, thêm khách và hoàn tác khoản ghi bằng tay", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Bắt đầu sổ mới", exact: true })
    .click();
  await page.getByLabel("Tên khách", { exact: true }).fill("Chị Mai");
  await page.getByRole("button", { name: "Lưu khách", exact: true }).click();
  await expect(
    page.getByRole("link").filter({ hasText: "Chị Mai" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link").filter({ hasText: "Chị Lan" }),
  ).toHaveCount(0);
  await page.getByRole("link").filter({ hasText: "Chị Mai" }).click();
  await expect(page.getByTestId("balance")).toHaveText("0đ");
  await page.getByRole("button", { name: "Ghi nợ", exact: true }).click();
  await page.getByRole("button", { name: "+50k", exact: true }).click();
  await page.getByRole("button", { name: "Xóa một số", exact: true }).click();
  await expect(page.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "5.000",
  );
  await page.getByRole("button", { name: "Nhập 0", exact: true }).click();
  await page.getByRole("button", { name: "Lưu ghi nợ", exact: true }).click();
  await expect(page.getByTestId("balance")).toHaveText("50.000đ");
  await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await expect(page.getByTestId("balance")).toHaveText("0đ");
  await expect(page.getByText("Đã hủy: Hoàn tác")).toBeVisible();
});

test("tìm không dấu, tab báo cáo và cài đặt không có đăng nhập", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("textbox", { name: "Tìm khách" }).fill("chi lan");
  await expect(
    page.getByRole("link").filter({ hasText: "Chị Lan" }),
  ).toHaveCount(1);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Báo cáo", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Nên thu trước" }),
  ).toBeVisible();
  await shot(page, "reports-360");
  await page.getByRole("link", { name: "Cài đặt", exact: true }).click();
  await page.getByLabel("Tên tiệm", { exact: true }).fill("Tạp hóa Cô Ba mới");
  await page.getByRole("button", { name: "Lưu cài đặt" }).click();
  await expect(page.getByRole("status")).toHaveText("Đã lưu cài đặt");
  await shot(page, "settings-360");
  await expect(
    page.getByRole("button", { name: /Đăng nhập|Đăng xuất/ }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Đăng nhập/ })).toHaveCount(0);
  await page.goto("/s/expired");
  await expect(
    page.getByRole("heading", { name: "Link không còn hiệu lực" }),
  ).toBeVisible();
});

test("tab micro mở sheet ghi nhanh, xác nhận rồi mới lưu và hoàn tác", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("button", { name: "Ghi nhanh", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Lời ghi nhanh" })
    .fill("chị Lan lấy 2 gói mì 85k");
  await shot(page, "quick-entry-360");
  await page.getByRole("button", { name: "Kiểm tra khoản ghi" }).click();
  const confirm = page.getByRole("dialog").last();
  await expect(confirm.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "85.000",
  );
  await confirm.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Đã ghi 85.000đ cho Chị Lan",
  );
  await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await page.getByRole("link").filter({ hasText: "Chị Lan" }).click();
  await expect(page.getByText("Đã hủy: Hoàn tác")).toBeVisible();
});

test("sửa sai bằng hủy và ghi lại, hẹn trả, chia sẻ và thu hồi", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await demo(page);
  await page.getByRole("link").filter({ hasText: "Chị Lan" }).click();
  await page.getByRole("button", { name: /Ghi nợ.*185.000đ/ }).click();
  await page.getByLabel("Lý do hủy").fill("Ghi nhầm số tiền");
  await page.getByRole("button", { name: "Ghi lại số tiền đúng" }).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("150000");
  await page.getByRole("button", { name: "Xác nhận hủy và ghi lại" }).click();
  await expect(page.getByTestId("balance")).toHaveText("150.000đ");
  await expect(page.getByText("Đã hủy: Ghi nhầm số tiền")).toBeVisible();
  await page.getByRole("button", { name: "Hẹn trả", exact: true }).click();
  await page.getByLabel("Ngày hẹn").fill("2026-12-30");
  await page.getByRole("button", { name: "Lưu hẹn trả" }).click();
  await expect(page.getByText(/Hẹn 30\/12: 150.000đ/)).toBeVisible();
  await page.getByRole("button", { name: "Lấy link xem sổ" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Thu hồi link" }).click();
  await expect(page.getByRole("status")).toHaveText("Đã thu hồi link");
  await page.getByRole("button", { name: "Lấy link xem sổ" }).click();
  const newLink = page.getByRole("link", { name: /http.*\/s\// });
  await expect(newLink).toBeVisible();
  await expect(newLink).not.toHaveAttribute("href", /\/s\/demo$/);
});
