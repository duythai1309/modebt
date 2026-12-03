import { test, expect, type Page } from "@playwright/test";
const customer = "00000000-0000-4000-8000-000000000003";
const supplier = "00000000-0000-4000-8000-000000000007";
const cases = [
  {
    kind: "credit",
    title: "Khách mua chịu",
    select: "Chọn khách",
    id: customer,
    preview: "155.000đ",
    total: "total-receivable",
    after: "815.000đ",
    sentence: "Quán cơm Bình Dân lấy hàng 85k",
  },
  {
    kind: "payment",
    title: "Khách trả nợ",
    select: "Chọn khách",
    id: customer,
    preview: "0đ",
    total: "total-receivable",
    after: "660.000đ",
    sentence: "Quán cơm Bình Dân trả 70k",
  },
  {
    kind: "purchase",
    title: "Nhập hàng trả sau",
    select: "Chọn nhà cung cấp",
    id: supplier,
    preview: "1.285.000đ",
    total: "total-payable",
    after: "2.735.000đ",
    sentence: "nhập Đại lý nước giải khát Thành Công 85k hẹn 15 ngày",
  },
] as const;
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ||
      ["blob:", "data:"].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("total-receivable")).toHaveText("730.000đ");
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
});
async function choose(page: Page, title: string) {
  const menu = page.locator(".compact-menu");
  if (await menu.isVisible()) {
    if (!(await menu.evaluate((e) => (e as HTMLDetailsElement).open)))
      await menu.locator("summary").click();
    await menu.getByRole("button", { name: /Ghi khoản mới/ }).click();
  } else
    await page
      .locator(".sidebar")
      .getByRole("button", { name: /Ghi khoản mới/ })
      .click();
  const chooser = page.getByRole("dialog");
  await expect(chooser.getByRole("heading")).toHaveText(
    "Bạn muốn ghi khoản nào?",
  );
  const choices = chooser.locator(".entry-choices > button");
  await expect(choices).toHaveCount(3);
  for (const button of await choices.all())
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await chooser.getByRole("button", { name: new RegExp("^" + title) }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText(title);
}
for (const c of cases) {
  test(`${c.kind}: own screen, top voice, preview, save and undo`, async ({
    page,
  }) => {
    await choose(page, c.title);
    const sheet = page.getByRole("dialog");
    await expect(
      sheet.getByRole("group", { name: "Loại giao dịch" }),
    ).toHaveCount(0);
    await sheet.getByLabel(c.select, { exact: true }).selectOption(c.id);
    const voice = (await sheet.getByTestId("entry-voice").boundingBox())!;
    const select = (await sheet
      .getByLabel(c.select, { exact: true })
      .boundingBox())!;
    expect(voice.y + voice.height).toBeLessThanOrEqual(select.y);
    expect(voice.height).toBeGreaterThanOrEqual(44);
    await expect(
      sheet
        .getByLabel(c.select)
        .locator(
          `option[value="${c.kind === "purchase" ? customer : supplier}"]`,
        ),
    ).toHaveCount(0);
    if (c.kind === "payment") {
      await expect(sheet).toContainText("Chưa thanh toán 70.000đ");
      await sheet
        .getByRole("button", { name: "Nhận đủ 70.000đ", exact: true })
        .click();
    } else await sheet.getByTestId("entry-amount").fill("85k");
    await expect(sheet.getByTestId("entry-preview")).toHaveText(c.preview);
    await expect(sheet.getByText("Hạn trả", { exact: true })).toHaveCount(
      c.kind === "purchase" ? 1 : 0,
    );
    await expect(sheet.locator(".entry-preview")).toContainText(
      c.kind === "purchase" ? "Còn phải trả" : "Còn phải thu",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(sheet.locator(".entry-preview")).toBeInViewport({ ratio: 1 });
    const previewBox = (await sheet.locator(".entry-preview").boundingBox())!;
    const saveBox = (await sheet.getByTestId("entry-save").boundingBox())!;
    expect(previewBox.y + previewBox.height).toBeLessThanOrEqual(saveBox.y);
    await sheet.getByRole("heading").click();
    await page.screenshot({
      path: `docs/screens/entry-${c.kind}-${page.viewportSize()!.width}.png`,
      animations: "disabled",
    });
    if (c.kind === "credit") {
      await sheet.getByTestId("entry-amount").focus();
      await page.keyboard.press("Enter");
    } else await sheet.getByTestId("entry-save").click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId(c.total)).toHaveText(c.after);
    await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
    await expect(page.getByTestId(c.total)).toHaveText(
      c.kind === "purchase" ? "2.650.000đ" : "730.000đ",
    );
  });
}
test("speech fills the fixed screen and requires explicit save", async ({
  page,
}) => {
  const c = cases[0];
  await choose(page, c.title);
  const sheet = page.getByRole("dialog");
  await sheet.getByTestId("entry-voice").click();
  await sheet.getByLabel("Lời ghi nhanh").fill(c.sentence);
  await sheet
    .getByRole("button", { name: "Kiểm tra khoản ghi", exact: true })
    .click();
  await expect(sheet.getByTestId("entry-voice-review")).toContainText(
    c.sentence,
  );
  await expect(sheet.getByTestId("quick-entry-sheet")).toHaveAttribute(
    "data-entry-kind",
    c.kind,
  );
  await expect(sheet.getByLabel(c.select, { exact: true })).toHaveValue(c.id);
  await expect(sheet.getByTestId("entry-amount")).toHaveValue("85.000");
  await expect(page.getByTestId(c.total)).toHaveText("730.000đ");
  await expect(page.locator(".toast")).toHaveCount(0);
  await sheet.getByTestId("entry-save").click();
  await expect(page.getByTestId(c.total)).toHaveText(c.after);
});

test("party list headers and details open the matching screen without a chooser", async ({
  page,
}) => {
  for (const c of [cases[0], cases[2]]) {
    await page.evaluate(
      (path) => {
        (
          window as unknown as {
            next: { router: { push(path: string): void } };
          }
        ).next.router.push(path);
      },
      c.kind === "credit" ? "/customers" : "/suppliers",
    );
    await page
      .locator(".pb-header")
      .getByRole("button", {
        name: c.kind === "credit" ? "Ghi khách mua chịu" : "Nhập hàng trả sau",
        exact: true,
      })
      .click();
    await expect(page.getByRole("dialog").getByRole("heading")).toHaveText(
      c.title,
    );
    await page.keyboard.press("Escape");
    await page
      .getByTestId(`party-row-${c.id}`)
      .filter({ visible: true })
      .getByRole("link")
      .click();
    const detail = page.getByTestId("party-detail").filter({ visible: true });
    for (const [button, title] of c.kind === "credit"
      ? [
          ["Nhận tiền", "Khách trả nợ"],
          ["Ghi thêm nợ", "Khách mua chịu"],
        ]
      : [
          ["Ghi là đã trả tiền", "Đã trả nhà cung cấp"],
          ["Nhập hàng trả sau", "Nhập hàng trả sau"],
        ]) {
      await detail.getByRole("button", { name: button, exact: true }).click();
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByRole("heading")).toHaveText(title);
      await expect(sheet.getByLabel(c.select, { exact: true })).toHaveValue(
        c.id,
      );
      await page.keyboard.press("Escape");
    }
  }
});
