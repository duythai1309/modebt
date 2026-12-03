import { test, expect } from "@playwright/test";
const screens = "docs/screens/elder-0312";
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-03T03:00:00Z") });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ||
      ["data:", "blob:"].includes(url.protocol)
      ? route.continue()
      : route.abort();
  });
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("capital-tile")).toBeVisible();
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
});

test("elder overview: plain explanations, large type, touch targets and mobile reading order", async ({
  page,
  isMobile,
}) => {
  for (const width of isMobile ? [390] : [1440, 1280]) {
    await page.setViewportSize({ width, height: isMobile ? 844 : 1000 });
    const root = page.locator(".ov-elder");
    await expect(
      root.getByText("Cập nhật trực tiếp", { exact: false }),
    ).toHaveCount(0);
    await expect(
      root.getByText("Tổng quan dòng tiền", { exact: true }),
    ).toHaveCount(0);
    await expect(
      root.getByText("Đối tác cần theo dõi", { exact: true }),
    ).toHaveCount(0);
    await expect(
      root.locator(
        "#incoming,.ov-meter,.ov-day-bars,.td-summary,.td-pri,.td-chip,[role=progressbar]",
      ),
    ).toHaveCount(0);
    await expect(root.locator(".ov-kpi-label")).toHaveText([
      "Tiền vốn của tiệm",
      "Khách còn nợ tiệm",
      "Tiệm còn nợ nhà cung cấp",
    ]);
    await expect(root.getByTestId("capital-total")).toHaveText(
      "Chưa nhập tiền vốn",
    );
    await expect(root.locator(".ov-kpis-secondary")).toContainText(
      "7 ngày tới: khách hẹn trả 120.000đ, tiệm phải trả 1.450.000đ.",
    );
    await expect(root.locator(".ov-kpis-secondary")).toContainText(
      "Trễ hẹn: 2 khoản — khách còn nợ 100.000đ.",
    );
    await expect(root.locator(".td-list > li")).toHaveCount(3);
    await expect(root.locator(".td-item").first()).toContainText(
      "Nhắc Quán cà phê Góc Phố trả 100.000đ — đã trễ 10 ngày.",
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const small = await root.evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>("*")]
        .filter(
          (e) =>
            [...e.childNodes].some(
              (n) => n.nodeType === 3 && n.textContent?.trim(),
            ) &&
            e.getBoundingClientRect().width > 0 &&
            e.getBoundingClientRect().height > 0 &&
            getComputedStyle(e).visibility !== "hidden" &&
            parseFloat(getComputedStyle(e).fontSize) < 15,
        )
        .map((e) => `${e.className}: ${getComputedStyle(e).fontSize}`),
    );
    expect(small).toEqual([]);
    const short = await root
      .locator("button,input,select,a")
      .evaluateAll((es) =>
        es
          .filter(
            (e) =>
              e.getBoundingClientRect().width > 0 &&
              e.getBoundingClientRect().height > 0 &&
              getComputedStyle(e).visibility !== "hidden" &&
              e.getBoundingClientRect().height < 47.9,
          )
          .map((e) => e.textContent?.trim() || e.getAttribute("aria-label")),
      );
    expect(short).toEqual([]);
    const primary = (await root.locator(".ov-kpis-primary").boundingBox())!;
    const todo = (await root.locator(".td").boundingBox())!;
    const secondary = (await root.locator(".ov-kpis-secondary").boundingBox())!;
    const calendar = (await root.locator(".ov-calendar-block").boundingBox())!;
    if (isMobile) {
      expect(primary.y + primary.height).toBeLessThanOrEqual(todo.y);
      expect(todo.y + todo.height).toBeLessThanOrEqual(secondary.y);
      expect(secondary.y + secondary.height).toBeLessThanOrEqual(calendar.y);
    } else expect(calendar.x + calendar.width).toBeLessThanOrEqual(todo.x);
    await page.screenshot({
      path: `${screens}/so-after-${width}.png`,
      fullPage: true,
      animations: "disabled",
    });
  }
});

test("three tasks per page retain later, done/undo, receipts and promise actions", async ({
  page,
}) => {
  const todo = page.getByRole("region", { name: "Hôm nay nên làm gì?" });
  const first = await todo.locator(".td-item-title").first().innerText();
  await todo
    .getByRole("button", { name: /^Để sau:/ })
    .first()
    .click();
  await expect(todo.locator(".td-item-title").first()).not.toHaveText(first);
  await todo.getByRole("button", { name: "Hiện lại 1 việc để sau" }).click();
  await expect(todo.locator(".td-item-title").first()).toHaveText(first);
  await todo.getByRole("checkbox").first().click();
  await todo.getByRole("button", { name: "Xem việc đã làm xong" }).click();
  await expect(todo.getByRole("checkbox").first()).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await todo.getByRole("checkbox").first().click();
  await expect(todo.locator(".td-item-title").first()).toHaveText(first);
  await todo.getByRole("button", { name: "Xem việc tiếp theo" }).click();
  await expect(todo.locator(".td-item")).toHaveCount(2);
  await todo.getByRole("button", { name: "Việc trước" }).click();
  await expect(todo.locator(".td-item")).toHaveCount(3);
  await todo
    .getByRole("button", { name: "Nhận tiền", exact: true })
    .first()
    .click();
  const receipt = page.getByRole("dialog");
  await expect(
    receipt.getByRole("button", { name: "Khách trả nợ", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(receipt.getByLabel("Chọn khách", { exact: true })).toHaveValue(
    "00000000-0000-4000-8000-000000000001",
  );
  await page.keyboard.press("Escape");
  await todo.getByRole("button", { name: "Hẹn ngày trả", exact: true }).click();
  const promise = page.getByRole("dialog");
  await expect(promise.getByLabel("Số tiền", { exact: true })).toHaveValue(
    "330.000",
  );
  await promise.getByLabel("Ngày hẹn", { exact: true }).fill("2026-12-05");
  await promise
    .getByRole("button", { name: "Lưu hẹn thanh toán", exact: true })
    .click();
  await expect(promise).toBeHidden();
  await expect(
    todo.getByRole("button", { name: "Hẹn ngày trả", exact: true }),
  ).toHaveCount(0);
});

test("day selection keeps readable contrast; the list explains its money and remains sortable", async ({
  page,
}) => {
  const calendar = page.getByRole("region", {
    name: "Lịch hẹn thu tiền và trả tiền",
    exact: true,
  });
  await calendar.locator('[data-date="2026-12-04"]').click();
  const selectors =
    ".ov-kpi-label,.ov-kpi-sub,.td-item-title,.ov-calendar-key,.ov-day-num,.ov-day-late,.ov-day-totals span";
  const lowContrast = await page.locator(selectors).evaluateAll((es) => {
    const rgb = (s: string) => (s.match(/[\d.]+/g) || []).map(Number);
    const luminance = (values: number[]) =>
      values
        .slice(0, 3)
        .map((v) => {
          const n = v / 255;
          return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        })
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return es
      .filter((e) => e.getBoundingClientRect().width > 0)
      .flatMap((e) => {
        let ancestor: Element | null = e;
        let background = [255, 255, 255];
        while (ancestor) {
          const b = rgb(getComputedStyle(ancestor).backgroundColor);
          if (b.length === 3 || b[3] === 1) {
            background = b;
            break;
          }
          ancestor = ancestor.parentElement;
        }
        const fg = luminance(rgb(getComputedStyle(e).color)),
          bg = luminance(background);
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        return ratio < 4.5 ? [{ text: e.textContent?.trim(), ratio }] : [];
      });
  });
  expect(lowContrast).toEqual([]);
  await page.getByRole("tab", { name: "Danh sách khoản", exact: true }).click();
  const list = page.locator(".ov-items");
  await expect(list.getByRole("heading")).toHaveText(
    "Các khoản hẹn thu và trả tiền",
  );
  await expect(list).not.toContainText(/chênh|rủi ro|đối tác|số dư/i);
  await list.getByRole("combobox").selectOption("amount:-1");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
  const small = await list.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>("*")]
      .filter(
        (e) =>
          [...e.childNodes].some(
            (n) => n.nodeType === 3 && n.textContent?.trim(),
          ) &&
          e.getBoundingClientRect().width > 0 &&
          e.getBoundingClientRect().height > 0 &&
          parseFloat(getComputedStyle(e).fontSize) < 15,
      )
      .map((e) => `${e.className}: ${getComputedStyle(e).fontSize}`),
  );
  expect(small).toEqual([]);
});
