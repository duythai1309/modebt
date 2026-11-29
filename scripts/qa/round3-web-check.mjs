// Real-backend browser check of round 3 web pages. Usage: node scripts/qa/round3-web-check.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3100", out = process.argv[3] ?? "docs/qa";
const browser = await chromium.launch({ channel: "chrome" });
const log = [];
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => { if (r.url().includes("/api/") && r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(base + "/so"); await page.waitForLoadState("networkidle");
  const demo = page.getByRole("button", { name: /dữ liệu mẫu/i });
  await demo.first().waitFor({ timeout: 20000 });
  await demo.first().click();
  await page.getByText(/Quán cà phê Góc Phố/).first().waitFor({ timeout: 20000 });
  for (const path of ["/so", "/cashflow", "/ask", "/import", "/settings"]) {
    await page.goto(base + path); await page.waitForLoadState("networkidle"); await page.waitForTimeout(1200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const text = (await page.locator("main").innerText().catch(() => "")).replace(/\s+/g, " ");
    const bad = /\bnợ\b|VietQR|undefined|NaN/i.exec(text)?.[0];
    await page.screenshot({ path: `${out}/r3-${path.slice(1)}-${w}.png`, fullPage: true });
    log.push(`${!overflow && !bad ? "OK  " : "FAIL"} | ${w} ${path} | tràn=${overflow} chữ lạ=${bad ?? "-"} | ${text.slice(0, 110)}`);
  }
  if (w === 1440) {
    await page.goto(base + "/ask"); await page.waitForLoadState("networkidle");
    const box = page.getByRole("textbox").first();
    await box.fill("Nhập thêm 8 triệu bánh kẹo Tết được không?");
    await page.getByRole("button", { name: /hỏi|gửi|xem/i }).first().click();
    await page.waitForTimeout(6000);
    const t = (await page.locator("main").innerText()).replace(/\s+/g, " ");
    log.push(`${/chưa nên|3\.000\.000|3 triệu/i.test(t) ? "OK  " : "FAIL"} | hỏi nhập hàng trên web | ${(t.match(/Chưa nên[^.]{0,80}/i) ?? [""])[0]}`);
    await page.screenshot({ path: `${out}/r3-ask-answer-1440.png`, fullPage: true });
  }
  log.push(`     | lỗi JS/API ${w}: ${errors.length ? errors.join("; ") : "không"}`);
  await ctx.close();
}
await browser.close(); console.log(log.join("\n"));
