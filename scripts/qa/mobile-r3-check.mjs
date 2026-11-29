// Real-backend check of round 3 iPhone screens on the Expo web build (390x844).
// Needs backend on 3100 and Expo web on 8082. Test-only: CORS disabled in this browser.
import { chromium } from "playwright";
const app = process.argv[2] ?? "http://localhost:8082", out = process.argv[3] ?? "docs/qa";
const browser = await chromium.launch({ channel: "chrome", args: ["--disable-web-security"] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
const errors = [], log = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => { if (r.url().includes(":3100/api/") && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });
await page.goto(app); 
await page.getByText(/dữ liệu mẫu/i).first().waitFor({ timeout: 60000 });
await page.getByText(/dữ liệu mẫu/i).first().click();
await page.getByText(/Quán cà phê Góc Phố|730\.000/).first().waitFor({ timeout: 30000 });
const routes = ["family", "", "drawer", "profit", "ask", "paylater", "incoming", "due-alerts", "weekly", "family", "scan-book", "scan-invoice", "settings"];
for (const r of routes) {
  await page.goto(`${app}/${r}`); await page.waitForTimeout(3500);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const bad = /\bnợ\b|VietQR|undefined|NaN|\[object/i.exec(text)?.[0];
  await page.screenshot({ path: `${out}/iphone-r3-${r || "today"}.png` });
  log.push(`${!overflow && !bad ? "OK  " : "FAIL"} | /${r} | tràn=${overflow} chữ lạ=${bad ?? "-"} | ${text.slice(0, 120)}`);
}
// Ask-buy end to end
await page.goto(`${app}/ask`); await page.waitForTimeout(2500);
const box = page.getByRole("textbox").first();
if (await box.count()) {
  await box.fill("Nhập thêm 8 triệu bánh kẹo Tết được không?");
  await page.getByText("Hỏi Modebt", { exact: true }).first().click();
  await page.waitForTimeout(8000);
  const t = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  log.push(`${/Chưa nên|3 triệu|3\.000\.000/i.test(t) ? "OK  " : "FAIL"} | hỏi nhập hàng | ${(t.match(/Chưa nên[^.]{0,70}/i) ?? [t.slice(0, 90)])[0]}`);
  await page.screenshot({ path: `${out}/iphone-r3-ask-answer.png` });
}
log.push(`     | lỗi JS/API: ${errors.length ? [...new Set(errors)].join("; ") : "không"}`);
console.log(log.join("\n")); await browser.close();
