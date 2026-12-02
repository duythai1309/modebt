import { test, expect, type Page } from "@playwright/test";

const saoViet = "00000000-0000-4000-8000-000000000005";

test.beforeEach(async ({ page }) => {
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

for (const width of [1440, 1280]) {
  test(`Danh sách khách / NCC: hai cột cân (|chênh| < 60px) ở ${width}`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "SME Desktop", "chỉ màn rộng");
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/customers", "/suppliers"]) {
      await go(page, path);
      await expect(
        page
          .locator(".pb-layout")
          .filter({ visible: true })
          .locator("[data-fill]"),
      ).not.toHaveCount(0);
      await expect
        .poll(() => columnGap(page), { message: path })
        .toBeLessThan(60);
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
        .toBeLessThan(60);
      const tabs = page
        .locator(".pb-master")
        .filter({ visible: true })
        .getByRole("tab");
      for (let t = 1; t < (await tabs.count()); t++) {
        await tabs.nth(t).click();
        await expect
          .poll(() => columnGap(page), { message: `${path} lọc ${t}` })
          .toBeLessThan(60);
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
  await expect(detail.locator(".pb-hero-amount")).toContainText("Trả dư");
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
