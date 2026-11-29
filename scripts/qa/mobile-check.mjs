// Real-backend check of the Expo web build at 390x844. Needs: backend on :3100, `npx expo start --port 8082` in mobile/ with EXPO_PUBLIC_MOCK=0,
// and a Vietnamese WAV in VOICE_WAV (e.g. `say -v Linh -o v.aiff "Quán cơm Bình Dân trả bảy mươi nghìn" && afconvert -f WAVE -d LEI16@48000 v.aiff v.wav`).
// --disable-web-security is test-only: web build and API are on different ports; the iPhone app has no CORS.
import { chromium } from "@playwright/test";
const S = process.env.OUT || "/tmp/modebt-qa/"; await import("node:fs").then(fs => fs.mkdirSync(S, { recursive: true }));
const b = await chromium.launch({ channel: "chrome", args: ["--disable-web-security", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${process.env.VOICE_WAV || S + "voice.wav"}%noloop`] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ["microphone", "clipboard-read", "clipboard-write"] });
const p = await ctx.newPage();
const res = [], apiErr = [], jsErr = [], api = [];
p.on("response", r => { const u = r.url(); if (u.includes("/api/")) { api.push(r.status() + " " + r.request().method() + " " + new URL(u).pathname); if (r.status() >= 400) apiErr.push(api.at(-1)); } });
p.on("response", async r => { if (r.url().includes("/api/ai/")) { try { console.log("  ", new URL(r.url()).pathname, "→", (await r.text()).slice(0, 200)); } catch {} } });
p.on("request", r => { if (r.url().includes("/api/ai/transcribe")) console.log("   upload bytes:", r.postDataBuffer()?.length, r.headers()["content-type"]?.slice(0, 40)); });
p.on("pageerror", e => jsErr.push(e.message));
const tab = async n => { for (let i = 0; i < 3; i++) { const t = p.getByRole("button", { name: "Đóng thông báo", exact: true }); if (await t.isVisible().catch(() => false)) await t.click().catch(() => {}); await p.getByRole("tab", { name: n, exact: true }).click(); await p.waitForTimeout(800); if ((await p.getByRole("tab", { name: n, exact: true }).getAttribute("aria-selected")) === "true") return; } };
const amt = async () => (await p.getByTestId("summary-amount").first().innerText()).trim();
const waitAmt = v => p.waitForFunction(v => [...document.querySelectorAll('[data-testid="summary-amount"]')].some(e => e.offsetParent && e.textContent.trim() === v), v, { timeout: 20000 });
const closeToast = async () => { const t = p.getByRole("button", { name: "Đóng thông báo", exact: true }); if (await t.isVisible().catch(() => false)) await t.click(); };
let n = 0;
async function step(name, fn) { try { res.push(["OK", name, (await fn()) ?? ""]); } catch (e) { res.push(["FAIL", name, String(e.message).split("\n")[0].slice(0, 170)]); await p.screenshot({ path: S + "m-fail-" + (++n) + ".png" }); } }
await step("Mở app, font Momo Trust Sans", async () => {
  await p.goto((process.env.APP_URL || "http://localhost:8082/")); await p.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }).waitFor({ timeout: 60000 });
  const ok = await p.evaluate(() => document.fonts.check('700 16px "Momo Trust Sans"') || [...document.fonts].some(f => /Momo/i.test(f.family) && f.status === "loaded"));
  const fams = await p.evaluate(() => [...new Set([...document.fonts].map(f => f.family))].join(","));
  if (!/Momo/i.test(fams)) throw new Error(fams); return fams.slice(0, 80) + " loaded=" + ok;
});
await step("Sổ mẫu (backend thật): Hôm nay 730.000đ", async () => { await p.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }).click(); await p.getByText("Sổ hôm nay", { exact: true }).first().waitFor({ timeout: 30000 }); await p.getByText("730.000đ").first().waitFor({ timeout: 20000 }); return "Chưa thu 730.000đ"; });
await p.screenshot({ path: S + "m-overview.png" });
await step("Tab Khách: 730.000đ", async () => { await tab("Khách"); await waitAmt("730.000đ"); });
await step("Tab Cần trả: 2.650.000đ", async () => { await tab("Cần trả"); await waitAmt("2.650.000đ"); });
await step("Tab Báo cáo: 1.920.000đ", async () => { await tab("Báo cáo"); await waitAmt("1.920.000đ"); });
await step("Nói thật: 'Quán cơm Bình Dân trả bảy mươi nghìn' → chuyển chữ + AI", async () => {
  await tab("Ghi giọng nói"); await p.getByRole("button", { name: "Bắt đầu nói", exact: true }).click();
  await p.getByText("Đang nghe…", { exact: true }).first().waitFor({ timeout: 15000 });
  await p.waitForTimeout(4000);
  await p.screenshot({ path: S + "m-listening.png" });
  await p.getByRole("button", { name: "Nói xong · Kiểm tra", exact: true }).click();
  const amount = p.getByLabel("Số tiền (đồng)", { exact: true });
  await p.waitForFunction(() => { const i = [...document.querySelectorAll("input")].find(x => x.getAttribute("aria-label") === "Số tiền (đồng)"); return i && i.value && i.value !== "0"; }, null, { timeout: 45000 });
  await p.screenshot({ path: S + "m-review.png" });
  const body = await p.locator("body").innerText(); const quote = (body.match(/[“"][^”"]{5,120}[”"]/) || [""])[0];
  return `nghe được ${quote} → số tiền ${await amount.inputValue()}`;
});
await step("Xác nhận ghi sổ → Hôm nay 660.000đ, rồi Hoàn tác → 730.000đ", async () => {
  await p.getByRole("button", { name: "Xác nhận ghi sổ", exact: true }).click();
  await p.getByTestId("toast").waitFor({ timeout: 20000 }); const t = await p.getByTestId("toast").innerText();
  await p.getByText("660.000đ").first().waitFor({ timeout: 20000 });
  await p.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await p.getByText("730.000đ").first().waitFor({ timeout: 20000 }); await closeToast(); return t.replace(/\n/g, " ").slice(0, 60);
});
await step("Nhập tay: nhập hàng chịu 600k hạn 7 ngày (Thành Công) → Cần trả 3.250.000đ", async () => {
  await tab("Ghi giọng nói"); await p.getByRole("button", { name: "Nhập bằng tay", exact: true }).click();
  await p.getByRole("button", { name: "▸ Nhập hàng chịu", exact: true }).click();
  await p.getByRole("button", { name: "Nhà cung cấp", exact: true }).click(); await p.getByRole("button", { name: "Đại lý nước giải khát Thành Công", exact: true }).click();
  await p.getByLabel("Số tiền (đồng)").fill("600000"); await p.getByRole("button", { name: "7 ngày", exact: true }).click();
  const due = await p.getByLabel("Ngày trả (YYYY-MM-DD)").inputValue();
  await p.getByRole("button", { name: "Kiểm tra khoản ghi", exact: true }).click(); await p.getByRole("button", { name: "Xác nhận ghi sổ", exact: true }).click();
  await closeToast().catch(() => {}); await p.waitForTimeout(500); await closeToast();
  await tab("Cần trả"); await waitAmt("3.250.000đ"); return "hạn " + due;
});
await step("Trả nhà cung cấp 400k → 2.850.000đ", async () => {
  await p.getByRole("button", { name: /Đại lý nước giải khát Thành Công/ }).first().click();
  await p.getByRole("button", { name: "Ghi đã trả", exact: true }).click(); await p.getByLabel("Số tiền (đồng)").fill("400000");
  await p.getByRole("button", { name: "Kiểm tra khoản ghi", exact: true }).click(); await p.getByRole("button", { name: "Xác nhận ghi sổ", exact: true }).click();
  await p.waitForTimeout(500); await closeToast(); await tab("Cần trả"); await waitAmt("2.850.000đ");
});
await step("Nhắc thanh toán: AI soạn tin, sao chép", async () => {
  await tab("Hôm nay"); await p.getByRole("button", { name: "Soạn lời nhắc →", exact: true }).click();
  const box = p.getByLabel("Nội dung gửi khách");
  await p.waitForFunction(() => /\d{2,3}\.000đ/.test([...document.querySelectorAll("textarea")].map(t => t.value).join(" ")), null, { timeout: 30000 });
  const v = await box.inputValue();
  await p.getByRole("button", { name: "Sao chép lời nhắc", exact: true }).click(); await p.getByTestId("toast").waitFor();
  await p.screenshot({ path: S + "m-remind.png" });
  if (/\bnợ\b|\*\*/.test(v)) throw new Error("tin có 'nợ' hoặc **: " + v);
  return v.replace(/\n/g, " ").replace(/https?:\/\/\S+/, "<link>").slice(0, 170);
});
await step("Không tràn ngang", async () => { if (!(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))) throw new Error("tràn"); });
for (const r of res) console.log(r.join(" | "));
console.log("API đã gọi:", [...new Set(api.map(a => a.replace(/[0-9a-f-]{36}/, ":id")))].join(", "));
console.log("API lỗi:", apiErr.length ? apiErr : "không"); console.log("Lỗi JS:", jsErr.length ? jsErr.slice(0, 3) : "không");
await b.close();
