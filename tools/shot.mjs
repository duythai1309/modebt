import { chromium } from "/Users/phamduythai/so-no-video/node_modules/playwright/index.mjs";
const [,, path, out, w = "1440", h = "900"] = process.argv;
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, locale: "vi-VN" });
await p.goto("http://127.0.0.1:3140" + path, { waitUntil: "networkidle", timeout: 120000 });
await p.waitForTimeout(2500);
await p.screenshot({ path: out });
console.log(p.url(), await p.title());
await b.close();
