import { test, expect, type Page } from "@playwright/test";
const ids = {
  coffee: "00000000-0000-4000-8000-000000000001",
  repair: "00000000-0000-4000-8000-000000000002",
  rice: "00000000-0000-4000-8000-000000000003",
  supplier: "00000000-0000-4000-8000-000000000007",
};
const errors = new Map<Page, string[]>();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on("pageerror", (e) => errors.get(page)?.push(e.message));
  await page.addInitScript(() => {
    const style = document.createElement("style");
    style.textContent = "nextjs-portal{display:none!important}";
    document.addEventListener("DOMContentLoaded", () =>
      document.head.appendChild(style),
    );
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
async function navigate(page: Page, label: string) {
  const mobile = page.locator(".compact-menu");
  if (await mobile.isVisible()) {
    if (!(await mobile.getAttribute("open"))) {
      if (await mobile.evaluate((e) => !(e as HTMLDetailsElement).open))
        await mobile.locator("summary").click();
    }
    await mobile.getByRole("link", { name: label, exact: true }).click();
  } else
    await page
      .locator(".sidebar")
      .getByRole("link", { name: label, exact: true })
      .click();
}
async function newEntry(page: Page) {
  if (await page.locator(".compact-menu").isVisible()) {
    const menu = page.locator(".compact-menu");
    if (await menu.evaluate((e) => !(e as HTMLDetailsElement).open))
      await menu.locator("summary").click();
    await menu.getByRole("button", { name: /Ghi khoản mới/ }).click();
  } else
    await page
      .locator(".sidebar")
      .getByRole("button", { name: /Ghi khoản mới/ })
      .click();
  await expect(page.getByRole("dialog")).toBeVisible();
}
async function demo(page: Page) {
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByTestId("total-receivable").filter({ visible: true }),
  ).toHaveText("730.000đ");
  await expect(
    page.getByTestId("total-payable").filter({ visible: true }),
  ).toHaveText("2.650.000đ");
}
async function closeToast(page: Page) {
  const b = page.getByRole("button", { name: "Đóng thông báo", exact: true });
  if (await b.isVisible()) await b.click();
}
async function shot(page: Page, name: string, mobile: boolean) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const bad = await page.locator("button,a,summary").evaluateAll((nodes) =>
    nodes
      .filter((n) => {
        const b = n.getBoundingClientRect();
        const style = getComputedStyle(n);
        return (
          b.width > 0 &&
          b.height > 0 &&
          style.visibility !== "hidden" &&
          (b.width < 43.9 || b.height < 43.9)
        );
      })
      .map((n) => n.getAttribute("aria-label") || n.textContent?.trim()),
  );
  expect(bad).toEqual([]);
  await page.screenshot({
    path: `docs/screens/sme-${name}-${mobile ? "mobile" : "desktop"}.png`,
    animations: "disabled",
    style:
      "*{content-visibility:visible!important}.phone-frame{transform:translateZ(0)!important}",
  });
}
async function selectParty(page: Page, id: string) {
  await page
    .getByTestId(`party-row-${id}`)
    .filter({ visible: true })
    .getByRole("link")
    .click();
  await page.waitForURL(new RegExp(id));
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toBeVisible();
}

test("9 artboard SME: ảnh chuẩn và số liệu đồng nhất", async ({
  page,
  isMobile,
}) => {
  await page.goto("/so");
  await expect(
    page.getByRole("heading", { name: "Mở sổ cho tiệm", exact: true }),
  ).toBeVisible();
  await shot(page, "welcome", isMobile);
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(
    page.getByTestId("total-receivable").filter({ visible: true }),
  ).toHaveText("730.000đ");
  await shot(page, "overview", isMobile);
  await navigate(page, "Khách hàng");
  await expect(
    page.getByRole("heading", { name: "Sổ theo khách hàng", exact: true }),
  ).toBeVisible();
  // Customers open on the largest balance first.
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("330.000đ");
  await shot(page, "customers", isMobile);
  await selectParty(page, ids.rice);
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("70.000đ");
  await page
    .getByTestId("party-detail")
    .filter({ visible: true })
    .getByRole("button", { name: "Ghi sổ", exact: true })
    .click();
  await page.getByLabel("Số tiền", { exact: true }).fill("85k");
  await expect(page.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "85.000",
  );
  await expect(
    page.getByTestId("entry-preview").filter({ visible: true }),
  ).toHaveText("155.000đ");
  await shot(page, "entry", isMobile);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await navigate(page, "Nhà cung cấp");
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("1.200.000đ");
  await expect(
    page
      .getByTestId("party-detail")
      .filter({ visible: true })
      .locator(".due-box"),
  ).toHaveCount(2);
  await shot(page, "suppliers", isMobile);
  await navigate(page, "Khách hàng");
  await selectParty(page, ids.coffee);
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("330.000đ");
  // Next keeps previously visited routes mounted but hidden; pick the visible link.
  await page
    .getByRole("link", { name: "Nhắc thanh toán", exact: true })
    .filter({ visible: true })
    .click();
  await expect(page.getByLabel("Lời nhắc", { exact: true })).toHaveValue(
    /Kính gửi Quán cà phê Góc Phố.*330\.000đ/,
  );
  await shot(page, "remind", isMobile);
  await navigate(page, "Báo cáo");
  await expect(
    page.getByRole("heading", { name: "Báo cáo", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/1\.450\.000đ/).first()).toBeVisible();
  await shot(page, "reports", isMobile);
  await navigate(page, "Cài đặt");
  await expect(
    page.getByRole("img", { name: "Mã thanh toán MoMo xem trước" }),
  ).toBeVisible();
  await shot(page, "settings", isMobile);
  // The customer statement is opened from the customer's "Link xem sổ".
  await navigate(page, "Khách hàng");
  await selectParty(page, ids.rice);
  await page
    .getByRole("button", { name: "Link xem sổ", exact: true })
    .filter({ visible: true })
    .click();
  await page
    .getByRole("button", { name: "Lấy link xem sổ", exact: true })
    .click();
  await page.getByRole("link", { name: /http.*\/s\// }).click();
  await expect(
    page.getByRole("heading", {
      name: "Sổ của Quán cơm Bình Dân",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Mã thanh toán MoMo", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByTestId("statement-balance").filter({ visible: true }),
  ).toHaveText("70.000đ");
  await shot(page, "statement", isMobile);
  expect(await page.locator("body").innerText()).not.toMatch(
    /nợ|VietQR|Sổ Nợ/i,
  );
});

test("mở sổ → mua chịu → nhập hàng có hạn → lịch trả → nhận tiền → nhắc → đối chiếu", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await demo(page);
  await newEntry(page);
  await page.getByLabel("Chọn khách", { exact: true }).selectOption(ids.rice);
  await page.getByLabel("Số tiền", { exact: true }).fill("85k");
  await page.getByTestId("entry-save").filter({ visible: true }).click();
  await expect(page.locator(".toast").getByRole("status")).toContainText(
    "Đã ghi 85.000đ cho Quán cơm Bình Dân",
  );
  await closeToast(page);
  await expect(
    page.getByTestId("total-receivable").filter({ visible: true }),
  ).toHaveText("815.000đ");
  await newEntry(page);
  await page
    .getByRole("button", { name: "Nhập hàng chịu", exact: true })
    .click();
  await page
    .getByLabel("Chọn nhà cung cấp", { exact: true })
    .selectOption(ids.supplier);
  await page.getByLabel("Số tiền", { exact: true }).fill("600k");
  await page.getByRole("button", { name: "7 ngày", exact: true }).click();
  await page.getByTestId("entry-save").filter({ visible: true }).click();
  await closeToast(page);
  await expect(
    page.getByTestId("total-payable").filter({ visible: true }),
  ).toHaveText("3.250.000đ");
  await expect(page.getByTestId("pay-week")).toHaveText("2.050.000đ");
  await navigate(page, "Nhà cung cấp");
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("1.800.000đ");
  await page
    .getByRole("button", { name: "Đặt nhắc trước hạn", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Đã bật nhắc trước hạn", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByTestId("party-detail")
      .filter({ visible: true })
      .getByRole("link", { name: "Nhắc thanh toán", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Ghi đã trả", exact: true }).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("400000");
  await page.getByTestId("entry-save").filter({ visible: true }).click();
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("1.400.000đ");
  await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("1.800.000đ");
  await expect(page.getByText("Đã hủy: Hoàn tác")).toBeVisible();
  await navigate(page, "Khách hàng");
  await selectParty(page, ids.rice);
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("155.000đ");
  await page
    .getByTestId("party-detail")
    .filter({ visible: true })
    .getByRole("button", { name: "Nhận tiền", exact: true })
    .click();
  await page.getByLabel("Số tiền", { exact: true }).fill("20000");
  await page.getByTestId("entry-save").filter({ visible: true }).click();
  await expect(
    page.getByTestId("party-balance").filter({ visible: true }),
  ).toHaveText("135.000đ");
  await closeToast(page);
  await page
    .getByRole("link", { name: "Nhắc thanh toán", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Nhẹ nhàng", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Rõ ràng", exact: true }).click();
  await expect(page.getByLabel("Lời nhắc", { exact: true })).toHaveValue(
    /135\.000đ/,
  );
  await page.getByRole("button", { name: "Sao chép", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Đã sao chép lời nhắc");
  let question = "";
  page.once("dialog", (d) => {
    question = d.message();
    void d.dismiss();
  });
  await page.getByRole("button", { name: "Sao chép", exact: true }).click();
  expect(question).toContain("Bạn vừa nhắc Quán cơm Bình Dân hôm nay");
  await page.getByRole("link", { name: "Về sổ khách", exact: true }).click();
  await page.getByRole("button", { name: "Link xem sổ", exact: true }).click();
  await page
    .getByRole("button", { name: "Lấy link xem sổ", exact: true })
    .click();
  await page.getByRole("link", { name: /http.*\/s\// }).click();
  await expect(
    page.getByTestId("statement-balance").filter({ visible: true }),
  ).toHaveText("135.000đ");
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.locator(".public-workspace")).not.toContainText(
    "Đại lý nước giải khát",
  );
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Lưu ảnh QR", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("modebt-thanh-toan.png");
  await page
    .getByRole("button", {
      name: "Sao chép nội dung chuyển khoản",
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    "Đã sao chép nội dung chuyển khoản",
  );
});

test("mở sổ mới, tìm không dấu, phím N/Esc và nhắc nhà cung cấp chỉ nội bộ", async ({
  page,
  isMobile,
}) => {
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Bắt đầu sổ mới", exact: true })
    .click();
  await page
    .getByLabel("Tên cửa hàng hoặc doanh nghiệp (bắt buộc)")
    .fill("Cửa hàng An Tâm");
  await page
    .getByRole("button", { name: "Để sau · bổ sung ngân hàng", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Sổ đã sẵn sàng", exact: true }),
  ).toBeVisible();
  await newEntry(page);
  await page.getByRole("button", { name: "Khách mới", exact: true }).click();
  await page.getByLabel("Tên khách mới", { exact: true }).fill("Quán mới");
  await page.getByRole("button", { name: "Thêm vào sổ", exact: true }).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("50000");
  await page.getByTestId("entry-save").filter({ visible: true }).click();
  await closeToast(page);
  await expect(
    page.getByTestId("total-receivable").filter({ visible: true }),
  ).toHaveText("50.000đ");
  await navigate(page, "Khách hàng");
  await page.getByLabel("Tìm khách", { exact: true }).fill("quan moi");
  await expect(
    page
      .getByTestId("customer-table")
      .filter({ visible: true })
      .getByRole("link"),
  ).toHaveCount(1);
  if (!isMobile) {
    await page.getByRole("heading", { name: "Sổ theo khách hàng" }).click();
    await page.keyboard.press("n");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("/");
    await expect(page.getByLabel("Tìm khách", { exact: true })).toBeFocused();
  }
});

test("giọng nói giữ câu gốc và có thể ghi nhập hàng chịu", async ({ page }) => {
  await page.addInitScript(() => {
    class FakeRecognition {
      lang = "";
      interimResults = false;
      onresult: ((e: { results: { transcript: string }[][] }) => void) | null =
        null;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      start() {
        this.onresult?.({
          results: [
            [
              {
                transcript:
                  "nhập Đại lý nước giải khát Thành Công 600k hẹn 15 ngày",
              },
            ],
          ],
        });
        setTimeout(() => this.onend?.(), 100);
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      FakeRecognition;
  });
  await demo(page);
  await newEntry(page);
  await page.getByRole("button", { name: "Nói thay gõ", exact: true }).click();
  await page.getByRole("button", { name: "Nói để ghi", exact: true }).click();
  await expect(
    page.getByTestId("voice-confirmation").filter({ visible: true }),
  ).toContainText("nhập Đại lý nước giải khát Thành Công 600k hẹn 15 ngày");
  await expect(page.getByLabel("Loại giao dịch", { exact: true })).toHaveValue(
    "purchase",
  );
  await expect(page.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "600.000",
  );
  await page
    .getByRole("button", { name: "Lưu giao dịch", exact: true })
    .click();
  await expect(page.locator(".toast").getByRole("status")).toContainText(
    "Đã ghi 600.000đ",
  );
  await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await expect(
    page.getByTestId("total-payable").filter({ visible: true }),
  ).toHaveText("2.650.000đ");
});
