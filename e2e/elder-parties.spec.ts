import { test, expect } from "@playwright/test";

for (const width of [1440, 1280, 390]) {
  test(`Chủ tiệm lớn tuổi: chữ, nút, bố cục và hành động ở ${width}px`, async ({ page }, info) => {
    test.skip(info.project.name !== "SME Desktop", "cỡ màn được đặt trong bài kiểm tra");
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.clock.setFixedTime(new Date("2026-12-03T05:00:00Z"));
    await page.route(/^https?:\/\//, (route) => new URL(route.request().url()).hostname === "localhost" ? route.continue() : route.abort());
    await page.goto("/so");
    await page.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }).click();
    await expect(page.getByTestId("total-receivable")).toBeVisible();
    for (const role of ["customers", "suppliers"]) {
      await page.evaluate((path) => (window as unknown as { next: { router: { push(p: string): void } } }).next.router.push(path), `/${role}`);
      const book = page.locator(".pb").filter({ visible: true });
      await expect(book.getByTestId("party-detail")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(book.locator(".pb-bar, .pb-risk i, .pb-eyebrow")).toHaveCount(0);
      await expect(book).not.toContainText(/Rủi ro|Đối chiếu|NCC|đang mở|kỳ sớm nhất|Tổng quan &/);
      if (role === "customers") {
        await expect(book.getByRole("heading", { level: 1 })).toHaveText("Khách hàng nợ tiệm");
        await expect(book.getByRole("tab")).toHaveCount(3);
        await expect(book.getByRole("heading", { name: "Tất cả khách", exact: true })).toBeVisible();
        const actions = book.getByTestId("party-detail");
        for (const name of ["Nhận tiền", "Ghi thêm nợ", "Hẹn ngày trả", "Gửi sổ cho khách xem"])
          await expect(actions.getByRole("button", { name, exact: true })).toBeVisible();
        const order = await book.evaluate((root) => {
          const y = (selector: string) => root.querySelector(selector)!.getBoundingClientRect().top;
          return { money: y(".pb-money"), focus: y(".pb-focus"), list: y(".pb-master"), detail: y(".pb-detail") };
        });
        expect(order.list).toBeGreaterThan(order.money);
        if (width === 390) {
          expect(order.focus).toBeGreaterThan(order.money);
          expect(order.list).toBeGreaterThan(order.focus);
          expect(order.detail).toBeGreaterThan(order.list);
        }
        expect((await book.locator(".pb-money").boundingBox())!.height).toBeLessThan(250);
      } else {
        await expect(book.locator(".pb-upcoming")).toHaveCount(0);
        await expect(book.getByRole("heading", { name: "Tất cả nhà cung cấp", exact: true })).toBeVisible();
        await expect(book.getByRole("button", { name: "Ghi là đã trả tiền", exact: true })).toBeVisible();
        await expect(book.locator(".pb-mini")).toContainText("Phải trả trong 7 ngày tới");
        if (width > 1100) {
          await expect.poll(() => book.locator(".pb-sched tbody tr:not(.pb-group-head)").evaluateAll((rows) =>
            Math.max(...rows.map((row) => {
              const content = [...row.querySelectorAll("td > *")].map((node) => node.getBoundingClientRect().height);
              return row.getBoundingClientRect().height - Math.max(...content);
            })),
          )).toBeLessThanOrEqual(64);
        }
      }
      const defects = await book.evaluate((root) => {
        const errors: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const node = walker.currentNode;
          const parent = node.parentElement;
          if (!parent || !node.textContent?.trim() || parent.closest('[aria-hidden="true"],.sr-only') || !parent.checkVisibility()) continue;
          if (parent.getBoundingClientRect().width < 2) continue;
          const size = parseFloat(getComputedStyle(parent).fontSize);
          if (size < 15) errors.push(`${node.textContent.trim()} (${size}px)`);
        }
        for (const button of root.querySelectorAll<HTMLElement>("button,input,select")) {
          if (!button.checkVisibility()) continue;
          const rect = button.getBoundingClientRect();
          if (rect.height < 47.9 || parseFloat(getComputedStyle(button).fontSize) < 16)
            errors.push(`Nút/ô nhập quá nhỏ: ${button.textContent?.trim()} ${rect.height}px`);
        }
        for (const scroll of root.querySelectorAll<HTMLElement>(".table-scroll"))
          if (scroll.scrollWidth > scroll.clientWidth + 1) errors.push(`Bảng bị tràn: ${scroll.scrollWidth}/${scroll.clientWidth}`);
        return errors;
      });
      expect(defects, `${role} ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await book.getByRole("textbox", { name: role === "customers" ? "Tìm khách" : "Tìm nhà cung cấp", exact: true }).fill("không có tên này");
      await expect(book.getByText("Chưa tìm thấy tên phù hợp.", { exact: true })).toBeVisible();
      if (role === "customers") await expect(book.locator(".pb-money")).toContainText("5 khách chưa trả hết");
      await book.getByRole("textbox", { name: role === "customers" ? "Tìm khách" : "Tìm nhà cung cấp", exact: true }).clear();
      await expect(book.locator('[data-testid^="party-row-"]')).not.toHaveCount(0);
    }
  });
}
