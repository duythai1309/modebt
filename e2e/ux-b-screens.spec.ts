import { test, expect } from "@playwright/test";

// UX_SCREEN_PHASE=before|after PLAYWRIGHT_PORT=3132 npm run e2e -- e2e/ux-b-screens.spec.ts --project='SME Desktop'
for (const width of [1440, 1280, 390]) {
  test(`Track B screenshots ${width}`, async ({ page }, info) => {
    const phase = process.env.UX_SCREEN_PHASE;
    test.skip(!phase || info.project.name !== "SME Desktop", "chụp khi được yêu cầu");
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.clock.setFixedTime(new Date("2026-12-03T05:00:00Z"));
    await page.route(/^https?:\/\//, (route) =>
      new URL(route.request().url()).hostname === "localhost"
        ? route.continue()
        : route.abort(),
    );
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = "nextjs-portal{display:none!important}";
        document.head.appendChild(style);
      });
    });
    await page.goto("/so");
    await page.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }).click();
    await expect(page.getByTestId("total-receivable")).toBeVisible();
    for (const [role, id] of [["customers", "00000000-0000-4000-8000-000000000002"], ["suppliers", "00000000-0000-4000-8000-000000000007"]]) {
      await page.evaluate((p) => (window as unknown as { next: { router: { push(p: string): void } } }).next.router.push(p), `/${role}/${id}`);
      await expect(page.getByTestId("party-detail").filter({ visible: true })).toBeVisible();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `docs/screens/${process.env.UX_SCREEN_DIR ?? "ux-0312"}/b-${phase}-${role}-${width}.png`, fullPage: true });
    }
  });
}
