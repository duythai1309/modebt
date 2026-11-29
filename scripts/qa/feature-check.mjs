import { chromium } from "@playwright/test";
const BASE = process.env.BASE || "http://localhost:3100";
const OUT = process.env.OUT || "/tmp/modebt-qa/"; await import("node:fs").then(fs => fs.mkdirSync(OUT, { recursive: true }));
const W = +(process.env.W || 1440), H = +(process.env.H || 900), TAG = process.env.TAG || "desk";
const b = await chromium.launch({ channel: "chrome" });
const ctx = await b.newContext({ viewport: { width: W, height: H }, permissions: ["clipboard-read", "clipboard-write"] });
const p = await ctx.newPage();
const res = []; const apiErr = []; const pageErr = [];
p.on("response", r => { if (r.url().includes("/api/") && r.status() >= 400) apiErr.push(r.status() + " " + r.request().method() + " " + new URL(r.url()).pathname); });
p.on("pageerror", e => pageErr.push(e.message));
p.on("dialog", d => d.dismiss());
const vis = (l) => l.filter({ visible: true }).first();
async function step(name, fn) {
  try { const v = await fn(); res.push(["OK", name, v ?? ""]); }
  catch (e) { res.push(["FAIL", name, String(e.message).split("\n")[0].slice(0, 160)]); await p.screenshot({ path: OUT + TAG + "-fail-" + res.length + ".png" }).catch(() => {}); }
}
async function nav(label) {
  const before = p.url();
  const m = p.locator(".compact-menu");
  if (await m.isVisible()) { if (await m.evaluate(e => !e.open)) await m.locator("summary").click(); await m.getByRole("link", { name: label, exact: true }).click(); }
  else await p.locator(".sidebar").getByRole("link", { name: label, exact: true }).click();
  await p.waitForURL(u => u.toString() !== before, { timeout: 15000 }).catch(() => {}); await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(800);
}
async function newEntry() {
  const m = p.locator(".compact-menu");
  if (await m.isVisible()) { if (await m.evaluate(e => !e.open)) await m.locator("summary").click(); await m.getByRole("button", { name: /Ghi khoản mới/ }).click(); }
  else await p.locator(".sidebar").getByRole("button", { name: /Ghi khoản mới/ }).click();
  await p.getByRole("dialog").waitFor();
}
async function pick(label, name) {
  const sel = p.getByLabel(label, { exact: true });
  const t0 = Date.now();
  await p.waitForFunction(([l, n]) => [...document.querySelectorAll("select")].some(s => s.getAttribute("aria-label") === l && [...s.options].some(o => o.textContent.includes(n))), [label, name], { timeout: 15000 }).catch(() => {});
  console.log("  (chờ danh sách " + label + ": " + (Date.now() - t0) + "ms)");
  const v = await sel.evaluate((s, n) => [...s.options].find(o => o.textContent.includes(n))?.value, name);
  if (!v) throw new Error("no option " + name);
  await sel.selectOption(v);
}
const text = async (id) => (await vis(p.getByTestId(id)).innerText()).trim();
const toastClose = async () => { const t = p.getByRole("button", { name: "Đóng thông báo", exact: true }); if (await t.isVisible().catch(() => false)) await t.click(); };
async function openParty(name) { await vis(p.getByRole("link", { name: new RegExp(name) })).click(); await p.waitForURL(/\/(customers|suppliers)\/[0-9a-f-]{36}/); await p.waitForFunction(n => [...document.querySelectorAll("h2,h1")].some(h => h.offsetParent && h.textContent.includes(n)), name, { timeout: 15000 }); }

await step("Landing / dùng font Momo Trust Sans", async () => {
  await p.goto(BASE + "/"); await p.waitForLoadState("networkidle");
  const f = await p.evaluate(() => getComputedStyle(document.querySelector("h1")).fontFamily);
  const ok = await p.evaluate(() => document.fonts.check('700 20px "Momo Trust Sans"'));
  const broken = await p.$$eval("img", a => a.filter(i => !i.naturalWidth).length);
  if (!f.includes("Momo") || !ok || broken) throw new Error(`font=${f} loaded=${ok} brokenImg=${broken}`);
  return f.split(",")[0];
});
await step("Landing → nút vào app /so", async () => { await p.locator('a[href="/so"]').first().click(); await p.waitForURL("**/so"); });
await step("App dùng font Momo", async () => {
  await p.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }).waitFor({ timeout: 20000 });
  const f = await p.evaluate(() => getComputedStyle(document.body).fontFamily); if (!/Momo|momo/i.test(f)) throw new Error(f); return f.split(",")[0];
});
await step("Mở sổ mẫu: 730.000đ / 2.650.000đ", async () => {
  await p.getByRole("button", { name: "Xem thử với dữ liệu mẫu", exact: true }).click();
  await vis(p.getByTestId("total-receivable")).waitFor({ timeout: 30000 });
  const r = await text("total-receivable"), y = await text("total-payable");
  if (r !== "730.000đ" || y !== "2.650.000đ") throw new Error(r + " / " + y); return r + " / " + y;
});
await step("Lịch trả 7 ngày = 1.450.000đ", async () => { await vis(p.getByText(/cần chuẩn bị 1\.450\.000đ/)).waitFor(); });
await step("Ghi khách mua chịu 85k (Quán cơm Bình Dân)", async () => {
  await newEntry(); await pick("Chọn khách", "Quán cơm Bình Dân");
  await p.getByLabel("Số tiền", { exact: true }).fill("85k"); await vis(p.getByTestId("entry-save")).click();
  await p.locator(".toast").getByRole("status").waitFor(); await toastClose();
  await p.waitForFunction(() => [...document.querySelectorAll('[data-testid="total-receivable"]')].some(e => e.offsetParent && e.textContent.trim() === "815.000đ"), null, { timeout: 15000 });
  return "tổng chưa thu 815.000đ";
});
await step("Nhập hàng chịu 600k hạn 7 ngày (Thành Công)", async () => {
  await newEntry(); await p.getByRole("button", { name: "Nhập hàng chịu", exact: true }).click();
  await pick("Chọn nhà cung cấp", "Thành Công");
  await p.getByLabel("Số tiền", { exact: true }).fill("600k"); await p.getByRole("button", { name: "7 ngày", exact: true }).click();
  await vis(p.getByTestId("entry-save")).click(); await p.locator(".toast").getByRole("status").waitFor(); await toastClose();
  await p.waitForFunction(() => [...document.querySelectorAll('[data-testid="total-payable"]')].some(e => e.offsetParent && e.textContent.trim() === "3.250.000đ"), null, { timeout: 15000 });
  return "tổng cần trả 3.250.000đ";
});
await step("Sổ nhà cung cấp: Thành Công 1.800.000đ", async () => {
  await nav("Nhà cung cấp"); await openParty("Thành Công"); const v = await text("party-balance"); if (v !== "1.800.000đ") throw new Error(v); return v;
});
await step("Ghi đã trả NCC 400k rồi Hoàn tác", async () => {
  await p.getByRole("button", { name: "Ghi đã trả", exact: true }).click();
  await p.getByLabel("Số tiền", { exact: true }).fill("400000"); await vis(p.getByTestId("entry-save")).click();
  await p.waitForFunction(() => [...document.querySelectorAll('[data-testid="party-balance"]')].some(e => e.offsetParent && e.textContent.trim() === "1.400.000đ"), null, { timeout: 15000 });
  await p.getByRole("button", { name: "Hoàn tác", exact: true }).click();
  await p.waitForFunction(() => [...document.querySelectorAll('[data-testid="party-balance"]')].some(e => e.offsetParent && e.textContent.trim() === "1.800.000đ"), null, { timeout: 15000 });
  return "1.400.000đ → hoàn tác → 1.800.000đ";
});
await step("Khách: nhận tiền 20k (Bình Dân 155k → 135k)", async () => {
  await nav("Khách hàng"); await openParty("Quán cơm Bình Dân");
  const before = await text("party-balance");
  await p.getByRole("button", { name: "Nhận tiền", exact: true }).click();
  await p.getByLabel("Số tiền", { exact: true }).fill("20000"); await vis(p.getByTestId("entry-save")).click();
  await p.waitForFunction(() => [...document.querySelectorAll('[data-testid="party-balance"]')].some(e => e.offsetParent && e.textContent.trim() === "135.000đ"), null, { timeout: 15000 });
  await toastClose(); return before + " → 135.000đ";
});
await step("Tìm khách không dấu 'goc pho'", async () => {
  await nav("Khách hàng"); await vis(p.getByLabel("Tìm khách", { exact: true })).fill("goc pho");
  await vis(p.getByTestId("customer-table").getByRole("link", { name: /Góc Phố/ })).waitFor(); await vis(p.getByLabel("Tìm khách", { exact: true })).fill("");
});
await step("Nhắc thanh toán: AI soạn lời nhắc có số dư", async () => {
  await openParty("Quán cơm Bình Dân"); await p.getByRole("link", { name: "Nhắc thanh toán", exact: true }).click();
  const box = p.getByLabel("Lời nhắc", { exact: true });
  await p.waitForFunction(() => /135\.000đ/.test(document.querySelector("textarea")?.value || ""), null, { timeout: 30000 });
  await p.getByRole("button", { name: "Rõ ràng", exact: true }).click();
  await p.waitForFunction(() => /135\.000đ/.test(document.querySelector("textarea")?.value || ""), null, { timeout: 30000 });
  const v = await box.inputValue(); const link = (v.match(/https?:\/\/\S+\/s\/\S+/) || [""])[0];
  if (!link) throw new Error("không có link xem sổ: " + v.slice(0, 120));
  await p.getByRole("button", { name: "Sao chép", exact: true }).click();
  await p.getByRole("status").filter({ hasText: "Đã sao chép" }).first().waitFor();
  return v.replace(/\n/g, " ").replace(/https?:\/\/\S+/, "<link>") + " | link " + link.replace(/\/s\/.*/, "/s/…");
});
await step("Không còn chữ 'nợ' trên màn hình khách", async () => { const t = await p.locator("main").innerText(); const m = t.match(/[^\n]*(?<![A-Za-zÀ-ỹ])nợ[^\n]*/i); if (m && !/công nợ/i.test(m[0])) throw new Error(m[0]); });
await step("Bản đối chiếu khách: số dư + QR MoMo", async () => {
  await p.getByRole("link", { name: "Về sổ khách", exact: true }).click();
  await p.getByRole("button", { name: "Link xem sổ", exact: true }).click();
  await p.getByRole("button", { name: "Lấy link xem sổ", exact: true }).click();
  const a = p.getByRole("link", { name: /http.*\/s\// }); const href = await a.getAttribute("href");
  const sp = await ctx.newPage(); await sp.goto(href.startsWith("http") ? href : BASE + href);
  const bal = (await vis(sp.getByTestId("statement-balance")).innerText()).trim();
  const qr = await sp.getByRole("link", { name: "Lưu ảnh QR", exact: true }).waitFor({ timeout: 10000 }).then(() => 1, () => 0);
  const leak = await sp.locator("body").innerText(); await sp.close();
  if (bal !== "135.000đ") throw new Error(bal); if (/Đại lý nước giải khát/.test(leak)) throw new Error("lộ nhà cung cấp");
  return `${bal}, QR ${qr ? "có" : "chưa cài ngân hàng"}`;
});
await step("Báo cáo thu và trả", async () => {
  await nav("Báo cáo"); const t = await p.locator("main").innerText();
  const m = t.match(/Đến hạn trả trong 7 ngày\s*([\d.]+đ)/); if (!/Phải thu trên 30 ngày/.test(t)) throw new Error(t.slice(0, 200)); return "trả trong 7 ngày " + (m ? m[1] : "?");
});
await step("Cài đặt cửa hàng hiển thị", async () => { await nav("Cài đặt"); await vis(p.getByRole("heading", { level: 1 })).waitFor(); return (await vis(p.getByRole("heading", { level: 1 })).innerText()); });
await step("AI đọc câu nói: 'Quán cơm Bình Dân lấy thêm 2 thùng nước 120 nghìn'", async () => {
  const r = await p.evaluate(async () => (await fetch("/api/ai/parse-entry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "Quán cơm Bình Dân lấy thêm 2 thùng nước 120 nghìn" }) })).json());
  if (r.parsed?.kind !== "credit" || r.parsed?.amount !== 120000) throw new Error(JSON.stringify(r).slice(0, 200));
  return `kind=${r.parsed.kind} amount=${r.parsed.amount} khách=${r.candidates?.[0]?.name} AI=${r.usedAi}`;
});
await step("AI đọc câu nhập hàng: 'nhập của đại lý Sao Mai 500 nghìn hẹn 15 ngày'", async () => {
  const r = await p.evaluate(async () => (await fetch("/api/ai/parse-entry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "nhập của đại lý Sao Mai 500 nghìn hẹn 15 ngày" }) })).json());
  if (r.parsed?.kind !== "purchase" || r.parsed?.amount !== 500000) throw new Error(JSON.stringify(r).slice(0, 200));
  return `kind=${r.parsed.kind} amount=${r.parsed.amount} NCC=${r.candidates?.[0]?.name} AI=${r.usedAi}`;
});
await step("Không tràn ngang", async () => { const ok = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); if (!ok) throw new Error("tràn"); });
await p.screenshot({ path: OUT + TAG + "-end.png" });
for (const r of res) console.log(r.join(" | "));
console.log("API lỗi:", apiErr.length ? apiErr : "không"); console.log("Lỗi JS:", pageErr.length ? pageErr : "không");
await b.close();
