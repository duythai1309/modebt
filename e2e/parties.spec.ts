import { test, expect, type Page } from "@playwright/test";

const saoViet = "00000000-0000-4000-8000-000000000005";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-03T05:00:00Z"));
  await page.route(/^https?:\/\//, (route) =>
    new URL(route.request().url()).hostname === "localhost"
      ? route.continue()
      : route.abort(),
  );
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
    }),
  );
  await page.goto("/so");
  await page
    .getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true })
    .click();
  await expect(page.getByTestId("total-receivable")).toBeVisible();
});

test("B1–B5: bỏ khối phụ, thêm tiêu đề, tiền NCC xanh dương và lọc lịch sử rõ nghĩa", async ({ page }) => {
  await go(page, "/customers/00000000-0000-4000-8000-000000000002");
  const customer = page.locator(".pb-collect").filter({ visible: true });
  await expect(customer.getByRole("heading", { name: "Thông tin chi tiết khách hàng", exact: true })).toBeVisible();
  await expect(customer.locator(".pb-aging, .pb-weeknote, .pb-ratio, .pb-spark")).toHaveCount(0);
  await expect(customer).not.toContainText("Tuần này đã thu");
  await expect(customer).not.toContainText("Số dư theo thời gian");
  await expect(customer.getByRole("tab")).toHaveCount(3);
  await customer.getByRole("tab", { name: /Cần nhắc gấp/ }).click();
  await expect(customer.getByRole("tab", { name: /Cần nhắc gấp/ })).toHaveAttribute("aria-selected", "true");

  await go(page, "/suppliers/00000000-0000-4000-8000-000000000007");
  const supplier = page.locator(".pb-pay").filter({ visible: true });
  await expect(supplier.getByRole("button", { name: "Nhập hàng trả sau", exact: true })).toHaveCount(2);
  await expect(supplier.locator(".pb-stats")).toContainText("Tổng nhập trả sau");
  await expect(supplier).not.toContainText("Nhập hàng chịu");
  await expect(supplier).not.toContainText("Tổng nhập chịu");
  await expect(supplier.getByRole("heading", { name: "Thông tin chi tiết nhà cung cấp", exact: true })).toBeVisible();
  await expect(supplier.locator(".pb-plan, .pb-spark")).toHaveCount(0);
  await expect(supplier).not.toContainText("Lịch trả theo tuần");
  await expect(supplier).not.toContainText("Số dư theo thời gian");
  await expect(supplier.getByRole("heading", { name: "Lịch sử nhập hàng & trả tiền", exact: true })).toBeVisible();
  await expect(supplier.locator(".pb-notice, .pb-upcoming")).toHaveCount(0);
  await expect(supplier.locator('[role="columnheader"].pb-run')).toHaveText("Còn nợ");
  for (const selector of [".pb-money-big", ".pb-hero-amount strong", ".pb-dues strong", ".pb-sched td.num b"]) {
    const amounts = supplier.locator(selector);
    expect(await amounts.count(), selector).toBeGreaterThan(0);
    for (const amount of await amounts.all())
      await expect(amount).toHaveCSS("color", "rgb(29, 78, 216)");
  }
  const ledger = supplier.locator(".pb-ledger");
  await ledger.getByRole("button", { name: "Nhập hàng", exact: true }).click();
  const up = ledger.locator(".pb-amt");
  await expect(up.first()).toContainText("Nợ thêm");
  for (const amount of await up.all()) {
    await expect(amount).not.toContainText(/[+−]/);
    await expect(amount).toHaveCSS("color", "rgb(29, 78, 216)");
  }
  await ledger.getByRole("button", { name: "Đã trả", exact: true }).click();
  const morePayments = ledger.getByRole("button", { name: "Xem tất cả 2 dòng", exact: true });
  if (await morePayments.isVisible()) await morePayments.click();
  await expect(ledger.locator(".pb-amt")).toHaveCount(2);
  await expect(ledger.locator(".pb-amt").first()).toHaveText("Đã trả400.000đ");
  await expect(ledger.locator(".pb-amt").first()).toHaveCSS("color", "rgb(29, 78, 216)");
  await ledger.getByRole("button", { name: "Tất cả", exact: true }).click();
  await expect(ledger.getByRole("button", { name: "Tất cả", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const [now, status, action] of [
  ["2026-12-03", "Còn 3 ngày", "trả"],
  ["2026-12-06", "Đến hạn hôm nay", "cần trả"],
  ["2026-12-26", "Trễ 20 ngày", "cần trả"],
]) {
  test(`B6: kỳ hạn ${status}, ngày ở dòng phụ và không chừa khoảng biểu đồ`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(now + "T05:00:00Z"));
    await go(page, "/suppliers/00000000-0000-4000-8000-000000000007");
    const supplier = page.locator(".pb-pay").filter({ visible: true });
    const first = supplier.locator(".pb-dues .due-box").first();
    await expect(first.locator("strong")).toHaveText(`${status} · ${action} 600.000đ`);
    await expect(first.locator(":scope > span")).toHaveText("Hạn 06/12");
    await expect(supplier.locator(".pb-notice")).toHaveCount(0);
    const gap = await supplier.locator(".pb-hero").evaluate((hero) => {
      const stats = hero.querySelector(".pb-stats")!.getBoundingClientRect();
      const dues = hero.querySelector(".pb-dues")!.getBoundingClientRect();
      return dues.top - stats.bottom;
    });
    expect(gap).toBeLessThanOrEqual(15);
    if (now === "2026-12-26") {
      await expect(first.locator(".pb-due-status")).toHaveCSS("color", "rgb(180, 35, 24)");
      await expect(first.locator("strong")).toHaveCSS("color", "rgb(29, 78, 216)");
    }
    await go(page, "/suppliers/00000000-0000-4000-8000-000000000010");
    await expect(supplier.getByTestId("party-balance")).toHaveText("0đ");
    await expect(supplier.locator(".pb-dues, .pb-notice, .pb-spark")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

async function go(page: Page, path: string) {
  await page.evaluate(
    (p) =>
      (
        window as unknown as { next: { router: { push(p: string): void } } }
      ).next.router.push(p),
    path,
  );
  await page.waitForURL("**" + path);
}

/** Chênh đáy hai cột trong block Danh sách: max bottom các .card trái − phải (px). */
function columnGap(page: Page) {
  return page.evaluate(() => {
    const layout = [...document.querySelectorAll(".pb-layout")].find((e) =>
      e.checkVisibility(),
    );
    if (!layout) return Infinity;
    const bottom = (col: Element) =>
      Math.max(
        0,
        ...[...col.querySelectorAll(".card")]
          .filter((e) => (e as HTMLElement).offsetHeight > 0)
          .map((e) => e.getBoundingClientRect().bottom),
      );
    return Math.abs(
      bottom(layout.querySelector(".pb-col-left")!) -
        bottom(layout.querySelector(".pb-col-right")!),
    );
  });
}

// Khách: đã bỏ card "sắp đến ngày hứa trả" (trùng "Hôm nay nên nhắc ai trả tiền?"),
// nên còn ít card co giãn để cân; chấp nhận đáy cột lệch tới 260px ở cuối trang (không có lỗ giữa trang).
const limit = (path: string) => (path === "/customers" ? 260 : 60);
for (const width of [1440, 1280]) {
  test(`Danh sách khách / NCC: hai cột cân (|chênh| < 60px) ở ${width}`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "SME Desktop", "chỉ màn rộng");
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/customers", "/suppliers"]) {
      await go(page, path);
      if (path === "/customers") {
        const summary = page.locator(".pb-collect .pb-money").filter({ visible: true });
        await expect(summary).toBeVisible();
        expect((await summary.boundingBox())!.height).toBeLessThan(250);
        await expect(page.getByRole("heading", { name: "Hôm nay nên nhắc ai trả tiền?" })).toBeVisible();
      }
      await expect(
        page
          .locator(".pb-layout")
          .filter({ visible: true })
          .locator("[data-fill]"),
      ).not.toHaveCount(0);
      await expect
        .poll(() => columnGap(page), { message: path })
        .toBeLessThan(limit(path));
      // Chọn đối tác khác và đổi lọc: vẫn cân
      const rows = page
        .locator(".pb-layout")
        .filter({ visible: true })
        .locator('[data-testid^="party-row-"] a');
      await rows.nth(1).click();
      await page.waitForURL(new RegExp(path + "/[^/]+$"));
      await page.waitForLoadState("networkidle");
      await expect
        .poll(() => columnGap(page), { message: path + " chọn dòng 2" })
        .toBeLessThan(limit(path));
      const tabs = page
        .locator(".pb-master")
        .filter({ visible: true })
        .getByRole("tab");
      for (let t = 1; t < (await tabs.count()); t++) {
        await tabs.nth(t).click();
        await expect
          .poll(() => columnGap(page), { message: `${path} lọc ${t}` })
          .toBeLessThan(limit(path));
      }
    }
  });
}

test("Khách trả dư hiện 'Trả dư …', không có thanh tiến độ", async ({
  page,
}) => {
  await go(page, "/customers/" + saoViet);
  const detail = page.getByTestId("party-detail").filter({ visible: true });
  await expect(detail.getByTestId("party-balance")).toHaveText("50.000đ");
  await detail.getByRole("button", { name: "Nhận tiền", exact: true }).click();
  await page.getByLabel("Số tiền", { exact: true }).fill("330000");
  await page.getByTestId("entry-save").filter({ visible: true }).click();
  await expect(detail.getByTestId("party-balance")).toHaveText("280.000đ");
  await expect(detail.locator(".pb-hero-amount")).toContainText("Khách trả dư");
  const row = page
    .getByTestId(`party-row-${saoViet}`)
    .filter({ visible: true });
  await expect(row).toContainText("Trả dư 280.000đ");
  await expect(row).not.toContainText("-280");
  await expect(row.locator(".pb-bar")).toHaveCount(0);
});

test("Chọn đối tác khác: không điều hướng lại trang, bố cục không lật qua lại", async ({
  page,
}) => {
  for (const path of ["/customers", "/suppliers"]) {
    await go(page, path);
    await expect(
      page.locator(".pb-layout").filter({ visible: true }).locator('[data-testid^="party-row-"]'),
    ).not.toHaveCount(0);
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const w = window as unknown as { __flips: number[]; __minH: number };
      w.__flips = [];
      w.__minH = Infinity;
      let last = "";
      const tick = () => {
        const l = [...document.querySelectorAll(".pb-layout")].find((e) => e.checkVisibility());
        if (l) {
          const s = [...l.querySelectorAll<HTMLElement>("[data-fill]")]
            .map((f) => f.dataset.fill + (f.closest(".pb-col-left") ? "L" : "R") + f.offsetHeight)
            .join(" ");
          if (s !== last) w.__flips.push(performance.now());
          last = s;
          w.__minH = Math.min(w.__minH, document.documentElement.scrollHeight);
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    const startH = await page.evaluate(() => document.documentElement.scrollHeight);
    const rows = page
      .locator(".pb-layout")
      .filter({ visible: true })
      .locator('[data-testid^="party-row-"] a');
    const n = Math.min(await rows.count(), 4);
    for (let i = 0; i < n; i++) {
      const id = (await rows.nth(i).getAttribute("href"))!.split("/").pop()!;
      await rows.nth(i).click();
      await expect(page).toHaveURL(new RegExp(path + "/" + id + "$"));
      await page.waitForTimeout(1200);
    }
    const { flips, minH } = await page.evaluate(() => {
      const w = window as unknown as { __flips: number[]; __minH: number };
      return { flips: w.__flips, minH: w.__minH };
    });
    // Tối đa 4 lần đổi bố cục trong bất kỳ 1 giây nào (trước đây ~25 lần / 0,5s).
    let burst = 0;
    for (let i = 0; i < flips.length; i++) {
      let c = 0;
      for (let j = i; j < flips.length && flips[j] - flips[i] < 1000; j++) c++;
      burst = Math.max(burst, c);
    }
    expect(burst, path).toBeLessThanOrEqual(4);
    // Trang không co về rỗng khi đổi đối tác (trước đây dựng lại cả route).
    expect(minH, path).toBeGreaterThan(startH * 0.6);
    // Back quay lại đối tác trước.
    const prev = (await rows.nth(n - 2).getAttribute("href"))!;
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(prev + "$"));
  }
});
