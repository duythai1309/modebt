import { chromium } from "/Users/phamduythai/so-no-video/node_modules/playwright/index.mjs";
const OUT = "/Users/phamduythai/modebt-video/capture/";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "vi-VN" });
await p.clock.setFixedTime(new Date("2026-12-03T02:00:00Z"));
await p.route(/^https?:\/\//, (r) => new URL(r.request().url()).hostname === "localhost" ? r.continue() : r.abort());
await p.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none!important}"; document.head.appendChild(s); }));
await p.goto("http://localhost:3140/so", { waitUntil: "networkidle", timeout: 120000 });
const seed = p.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true });
await seed.waitFor({ timeout: 30000 }); await seed.click();
await p.getByTestId("total-receivable").waitFor({ timeout: 30000 });
const shot = async (n) => { await p.waitForTimeout(1800); await p.screenshot({ path: OUT + n + ".png" }); console.log("shot", n, p.url()); };
await shot("web-so");
await p.screenshot({ path: OUT + "web-so-full.png", fullPage: true });
for (const [name, label] of [["web-customers", "Khách hàng"], ["web-suppliers", "Nhà cung cấp"]]) {
  await p.getByRole("link", { name: label }).first().click();
  await p.waitForLoadState("networkidle");
  await shot(name);
  await p.screenshot({ path: OUT + name + "-full.png", fullPage: true });
}
await b.close();
