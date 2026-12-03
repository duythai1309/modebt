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
async function tab(page: Page, name: string) {
  await page.getByRole("tab", { name, exact: true }).last().click();
}
async function demo(page: Page) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByText("Sổ hôm nay", { exact: true })).toBeVisible();
}
async function shot(page: Page, name: string) {
  const titles: Record<string, string> = {
    overview: "Sổ hôm nay",
    customers: "Khách hàng",
    suppliers: "Nhà cung cấp",
    reports: "Báo cáo",
    entry: "Trợ lý AI",
    listening: "Đang nghe…",
    review: "Kiểm tra khoản ghi",
    manual: "Nhập bằng tay",
    remind: "Nhắc thanh toán",
  };
  await expect(
    page.getByRole("heading", { name: titles[name], exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120);
  const bad = await page
    .locator("[role=button],[role=tab]")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => {
          const r = n.getBoundingClientRect();
          const st = getComputedStyle(n);
          return (
            st.visibility !== "hidden" &&
            r.width > 0 &&
            r.height > 0 &&
            (r.width < 43.9 || r.height < 43.9)
          );
        })
        .map((n) => n.getAttribute("aria-label") || n.textContent),
    );
  expect(bad).toEqual([]);
  await page.screenshot({
    path: `../docs/screens/iphone-${name}.png`,
    animations: "disabled",
  });
  expect(await page.locator("body").innerText()).not.toMatch(/nợ|VietQR/iu);
}
async function choice(page: Page, label: string, value: string) {
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.getByRole("button", { name: value, exact: true }).click();
}
async function scrollBottom(page: Page) {
  await page.getByTestId("page-scroll").evaluate((e) => {
    e.scrollTop = e.scrollHeight;
  });
}
test("9 màn iPhone theo artboard, mock 390×844", async ({ page }) => {
  await demo(page);
  await shot(page, "overview");
  await tab(page, "Khách");
  await expect(page.getByTestId("summary-amount")).toHaveText("730.000đ");
  await shot(page, "customers");
  await tab(page, "Cần trả");
  await expect(page.getByTestId("summary-amount")).toHaveText("2.650.000đ");
  await shot(page, "suppliers");
  await tab(page, "Báo cáo");
  await expect(page.getByTestId("summary-amount")).toHaveText("1.920.000đ");
  await shot(page, "reports");
  await tab(page, "Trợ lý AI");
  await shot(page, "entry");
  await page.getByRole("button", { name: "Bắt đầu nói", exact: true }).click();
  await expect(page.getByText("Đang nghe…", { exact: true })).toBeVisible();
  await shot(page, "listening");
  await page
    .getByRole("button", { name: "Nói xong · Kiểm tra", exact: true })
    .click();
  await expect(page.getByLabel("Số tiền (đồng)", { exact: true })).toHaveValue(
    "70000",
  );
  await shot(page, "review");
  await page.getByRole("button", { name: "Nói lại", exact: true }).click();
  await page
    .getByRole("button", { name: "Nhập bằng tay", exact: true })
    .click();
  await expect(page.getByLabel("Số tiền (đồng)", { exact: true })).toHaveValue(
    "",
  );
  await expect(
    page.getByRole("button", { name: "Khách hàng", exact: true }),
  ).toContainText("Quán cà phê Góc Phố");
  await shot(page, "manual");
  await tab(page, "Hôm nay");
  await page.getByRole("tab", { name: "Thu · Trả", exact: true }).click();
  await page
    .getByTestId("due-party-00000000-0000-4000-8000-000000000003")
    .getByRole("button", { name: "Nhắc", exact: true })
    .click();
  await expect(page.getByLabel("Nội dung gửi khách")).toHaveValue(
    /Kính gửi Quán cơm Bình Dân.*70\.000đ/,
  );
  await shot(page, "remind");
  await scrollBottom(page);
  await tab(page, "Hôm nay");
  await scrollBottom(page);
});
test("giọng nói → kiểm tra sửa số → lưu → hoàn tác, không tự lưu trước xác nhận", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("button", { name: "Bắt đầu nói", exact: true }).click();
  await page
    .getByRole("button", { name: "Nói xong · Kiểm tra", exact: true })
    .click();
  await page.getByLabel("Số tiền (đồng)").fill("20000");
  await page
    .getByRole("button", { name: "Xác nhận ghi sổ", exact: true })
    .click();
  await expect(page.getByTestId("toast")).toContainText("Khách trả nợ 20.000đ");
  await tab(page, "Khách");
  await expect(page.getByTestId("summary-amount")).toHaveText("710.000đ");
  await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await expect(page.getByTestId("summary-amount")).toHaveText("730.000đ");
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  await tab(page, "Trợ lý AI");
  await page.getByRole("button", { name: "Bắt đầu nói", exact: true }).click();
  await page
    .getByRole("button", { name: "Hủy lần ghi này", exact: true })
    .click();
  await tab(page, "Khách");
  await expect(page.getByTestId("summary-amount")).toHaveText("730.000đ");
});
test("nhập hàng chịu có hạn → lịch trả → payout → nhắc với số dư thật, copy và 24 giờ", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await demo(page);
  await tab(page, "Trợ lý AI");
  await page
    .getByRole("button", { name: "Nhập bằng tay", exact: true })
    .click();
  await page
    .getByRole("button", { name: "▸ Nhập hàng trả sau", exact: true })
    .click();
  await choice(page, "Nhà cung cấp", "Đại lý nước giải khát Thành Công");
  await page.getByLabel("Số tiền (đồng)").fill("600000");
  await page.getByRole("button", { name: "7 ngày", exact: true }).click();
  const due = await page.getByLabel("Ngày trả (YYYY-MM-DD)").inputValue();
  await page
    .getByRole("button", { name: "Kiểm tra khoản ghi", exact: true })
    .click();
  await expect(page.getByLabel("Ngày trả (YYYY-MM-DD)")).toHaveValue(due);
  await page
    .getByRole("button", { name: "Xác nhận ghi sổ", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  await tab(page, "Cần trả");
  await expect(page.getByTestId("summary-amount")).toHaveText("3.250.000đ");
  await page
    .getByRole("button", {
      name: "Đại lý nước giải khát Thành Công, 600.000đ",
      exact: true,
    })
    .first()
    .click();
  await page.getByRole("button", { name: "Ghi đã trả", exact: true }).click();
  await page.getByLabel("Số tiền (đồng)").fill("400000");
  await page
    .getByRole("button", { name: "Kiểm tra khoản ghi", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Xác nhận ghi sổ", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  await tab(page, "Cần trả");
  await expect(page.getByTestId("summary-amount")).toHaveText("2.850.000đ");
  await tab(page, "Hôm nay");
  await page.getByRole("tab", { name: "Thu · Trả", exact: true }).click();
  await page
    .getByTestId("due-party-00000000-0000-4000-8000-000000000003")
    .getByRole("button", { name: "Nhắc", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Sao chép lời nhắc", exact: true })
    .click();
  await expect(page.getByTestId("toast")).toContainText("Đã sao chép");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "70.000đ",
  );
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Sao chép lời nhắc", exact: true })
    .click();
  await expect(
    page.getByText(
      "Khách đã được nhắc trong 24 giờ qua. Bạn vẫn muốn nhắc tiếp?",
      { exact: true },
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Để sau", exact: true }).click();
});
test("mở sổ mới, tạo khách rõ ràng và ghi khoản đầu tiên", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Bắt đầu sổ mới", exact: true })
    .click();
  await page
    .getByLabel("Tên cửa hàng", { exact: true })
    .fill("Tạp hóa Mùa Xuân");
  await page
    .getByRole("button", {
      name: "Mở sổ mới · Để sau phần ngân hàng",
      exact: true,
    })
    .click();
  await expect(page.getByText("Sổ hôm nay", { exact: true })).toBeVisible();
  await tab(page, "Trợ lý AI");
  await page
    .getByRole("button", { name: "Nhập bằng tay", exact: true })
    .click();
  await page.getByLabel("Tên khách mới").fill("Quán ăn Bình Minh");
  await page.getByLabel("Số tiền (đồng)").fill("50000");
  await page
    .getByRole("button", { name: "Kiểm tra khoản ghi", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Thêm Quán ăn Bình Minh vào sổ", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Xác nhận ghi sổ", exact: true })
    .click();
  await tab(page, "Khách");
  await expect(page.getByTestId("summary-amount")).toHaveText("50.000đ");
});

test("share sheet: hủy không ghi nhật ký; chia sẻ thành công mới bật nhắc 24 giờ", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let count = 0;
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (content: { text: string }) => {
        count++;
        (window as unknown as { __lastShare: string }).__lastShare =
          content.text;
        if (count === 1) throw new DOMException("Dismissed", "AbortError");
      },
    });
  });
  await demo(page);
  await page.getByRole("tab", { name: "Thu · Trả", exact: true }).click();
  await page
    .getByTestId("due-party-00000000-0000-4000-8000-000000000003")
    .getByRole("button", { name: "Nhắc", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Chia sẻ qua Zalo", exact: true })
    .click();
  await expect(page.getByTestId("toast")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Chia sẻ qua tin nhắn", exact: true })
    .click();
  await expect(page.getByTestId("toast")).toContainText("Đã mở chia sẻ");
  expect(
    await page.evaluate(
      () => (window as unknown as { __lastShare: string }).__lastShare,
    ),
  ).toContain("70.000đ");
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Chia sẻ qua Zalo", exact: true })
    .click();
  await expect(
    page.getByText(
      "Khách đã được nhắc trong 24 giờ qua. Bạn vẫn muốn nhắc tiếp?",
      { exact: true },
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Để sau", exact: true }).click();
});

test("tên nghe sai có candidate: chọn đúng khách, đổi cùng vai trò và lưu không cần ngày trả", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("button", { name: "Bắt đầu nói", exact: true }).click();
  await page
    .getByRole("button", { name: "Nói xong · Kiểm tra", exact: true })
    .click();
  await expect(
    page.getByText("“Ăn cơm bìm dân trả bảy mươi nghìn.”", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Khách hàng", exact: true }),
  ).toContainText("Quán cơm Bình Dân");
  await expect(page.getByLabel("Tên khách mới")).toHaveCount(0);
  await choice(page, "Loại khoản", "Khách trả nợ");
  await expect(
    page.getByRole("button", { name: "Khách hàng", exact: true }),
  ).toContainText("Quán cơm Bình Dân");
  await choice(page, "Loại khoản", "Bán chịu");
  await expect(
    page.getByRole("button", { name: "Khách hàng", exact: true }),
  ).toContainText("Quán cơm Bình Dân");
  await choice(page, "Loại khoản", "Khách trả nợ");
  await expect(page.getByLabel("Ngày trả (YYYY-MM-DD)")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Xác nhận ghi sổ", exact: true })
    .click();
  await expect(page.getByTestId("toast")).toContainText(
    "Khách trả nợ 70.000đ · Quán cơm Bình Dân",
  );
  await tab(page, "Khách");
  await expect(page.getByTestId("summary-amount")).toHaveText("660.000đ");
});

test("không còn hẹn hôm nay vẫn nhắc khách collectFirst với số dư và lý do thật", async ({
  page,
}) => {
  await demo(page);
  await page.getByRole("button", { name: "Bắt đầu nói", exact: true }).click();
  await page
    .getByRole("button", { name: "Nói xong · Kiểm tra", exact: true })
    .click();
  await expect(page.getByLabel("Số tiền (đồng)")).toHaveValue("70000");
  await page
    .getByRole("button", { name: "Xác nhận ghi sổ", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Đóng thông báo", exact: true })
    .click();
  await page.getByRole("tab", { name: "Thu · Trả", exact: true }).click();
  await expect(
    page.getByTestId("due-party-00000000-0000-4000-8000-000000000003"),
  ).toHaveCount(0);
  const contact = page.getByTestId(
    "due-party-00000000-0000-4000-8000-000000000001",
  );
  await expect(
    contact.getByText("Quán cà phê Góc Phố", { exact: true }),
  ).toBeVisible();
  await expect(contact.getByText("330.000đ", { exact: true })).toBeVisible();
  await expect(
    contact.getByText("Lỡ hẹn 2 lần", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ghi khoản đầu tiên", exact: true }),
  ).toHaveCount(0);
  await contact.getByRole("button", { name: "Nhắc", exact: true }).click();
  await expect(page.getByLabel("Nội dung gửi khách")).toHaveValue(
    /Kính gửi Quán cà phê Góc Phố.*330\.000đ/,
  );
});
