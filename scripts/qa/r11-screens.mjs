// Chụp ảnh 3 trang (Tổng quan, Khách hàng, Nhà cung cấp) ở 1440 + 390 với dữ liệu mẫu (mock).
// node scripts/qa/r11-screens.mjs <base> <tag> [widths]   vd: node scripts/qa/r11-screens.mjs http://localhost:3111 after 1440,390
// In ra overflowX cho mỗi trang/chiều rộng (phải là 0).
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "http://localhost:3111";
const tag = process.argv[3] ?? "after";
const pages = [["overview", "/so"], ["customers", "/customers"], ["suppliers", "/suppliers"]];
const browser = await chromium.launch({ channel: "chrome" });
const widths = (process.argv[4] ?? "1440,390").split(",").map(Number);
for (const width of widths) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none!important}"; document.head.appendChild(s);
  }));
  await page.goto(base + "/so");
  await page.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }).click();
  await page.waitForTimeout(1500);
  for (const [name, path] of pages) {
    if (path !== "/so") {
      const link = page.locator(`a[href="${path}"]`).filter({ visible: true }).first();
      if (await link.count()) await link.click();
      else await page.evaluate((p) => window.next.router.push(p), path);
      await page.waitForURL("**" + path);
    }
    await page.waitForTimeout(1500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: `docs/screens/r11-${name}-${tag}-${width}.png`, fullPage: true });
    console.log(name, width, "overflowX", overflow);
  }
  await ctx.close();
}
await browser.close();
