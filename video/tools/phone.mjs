import { chromium } from "/Users/phamduythai/so-no-video/node_modules/playwright/index.mjs";
const OUT = "/Users/phamduythai/modebt-video/capture/";
const BOXES = {};
const boxes = async (name, texts) => { const r = {}; for (const t of texts) { const loc = p.getByText(t, { exact: false }); const n = await loc.count(); for (let i = n - 1; i >= 0; i--) { const bb = await loc.nth(i).boundingBox(); if (bb && bb.width > 0) { r[t] = [Math.round(bb.x), Math.round(bb.y), Math.round(bb.width), Math.round(bb.height)]; break; } } } BOXES[name] = r; };
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: "vi-VN", isMobile: true, hasTouch: true });
await p.clock.setFixedTime(new Date("2026-12-03T01:00:00Z"));
await p.route(/^https?:\/\//, (r) => new URL(r.request().url()).hostname === "localhost" ? r.continue() : r.abort());
await p.goto("http://localhost:8091/", { waitUntil: "networkidle" });
await p.getByText("Xem thử với dữ liệu mẫu").click();
await p.waitForTimeout(2500);
await boxes("ph-01-home", ["Nói để ghi sổ","Chụp hoá đơn","Hỏi hoặc ghi sổ bằng lời"]);
await p.screenshot({ path: OUT + "ph-01-home.png" });
const box = p.getByPlaceholder(/Hỏi hoặc ghi sổ/);
async function say(text, name) {
  await box.click(); await box.fill(text);
  await p.screenshot({ path: OUT + name + "-typed.png" });
  await box.press("Enter");
  await p.waitForTimeout(3500);
  await boxes(name, ["Xác nhận","Ghi Chị Hoa mua chịu 85.000đ","85.000đ","Cần trả trong 7 ngày","1.450.000đ","Chờ bạn xác nhận"]);
  await p.screenshot({ path: OUT + name + ".png" });
  const t = await p.locator("body").innerText(); console.log("=== " + name + "\n" + t.slice(-700));
}
await say("Chị Hoa mua chịu 85 nghìn", "ph-02-hoa");
const ok = p.getByText("Xác nhận", { exact: false }).last();
if (await ok.count()) { await ok.click(); await p.waitForTimeout(700); await boxes("ph-03-saved", ["Hoàn tác","Đã ghi 85.000đ"]); await p.screenshot({ path: OUT + "ph-03-saved.png" }); console.log("=== saved\n" + (await p.locator("body").innerText()).slice(-400)); }
await say("Tuần này mình cần trả nhà cung cấp bao nhiêu?", "ph-04-ask");
console.log("BOXES " + JSON.stringify(BOXES));
await b.close();
