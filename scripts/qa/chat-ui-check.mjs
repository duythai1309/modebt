// Real-backend UI check of Hỏi AI on web (/ask) and the iPhone web build (/ask). Test-only browser flags.
import { chromium } from "playwright";
const web = "http://localhost:3100", app = "http://localhost:8082", out = process.argv[2] ?? "docs/qa";
const browser = await chromium.launch({ channel: "chrome", args: ["--disable-web-security"] });
const log = [];
async function run(name, url, w, h, start) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.url().includes("/api/") && r.status() >= 400) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  await page.goto(url + start); await page.getByText(/dữ liệu mẫu/i).first().waitFor({ timeout: 60000 });
  await page.getByText(/dữ liệu mẫu/i).first().click(); await page.getByText(/Quán cà phê Góc Phố|730\.000/).first().waitFor({ timeout: 30000 });
  await page.goto(url + "/ask"); await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/r4-${name}-empty.png` });
  await page.getByText("Hôm nay nên nhắc khách nào?").first().click();
  await page.getByText(/Góc Phố/).nth(0).waitFor({ timeout: 30000 }); await page.waitForTimeout(6000);
  const box = page.getByRole("textbox").last();
  await box.fill("Nhập thêm 8 triệu bánh kẹo Tết được không?"); if (name === "web-1440") await box.press("Enter"); else await page.getByRole("button", { name: /^Gửi/ }).last().click();
  await page.waitForTimeout(12000);
  const t = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  await page.screenshot({ path: `${out}/r4-${name}-chat.png`, fullPage: true });
  log.push(`${/Chưa nên/i.test(t) && !overflow && !/\bnợ\b/.test(t) ? "OK  " : "FAIL"} | ${name} | tràn=${overflow} | lỗi: ${errors.join("; ") || "không"} | ${(t.match(/Chưa nên[^.]{0,60}/i) ?? [""])[0]}`);
}
await run("web-1440", web, 1440, 900, "/so");
await run("web-390", web, 390, 844, "/so");
await run("iphone", app, 390, 844, "");
console.log(log.join("\n")); await browser.close();
