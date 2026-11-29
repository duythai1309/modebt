// Real-backend smoke test for round 3 APIs (anonymous user, Bearer auth).
// Usage: node --env-file=.env.local scripts/qa/round3-api-check.mjs [baseUrl]
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3100";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
async function user() { const { data, error } = await sb.auth.signInAnonymously(); if (error) throw error; return data.session.access_token; }
const results = [];
const ok = (name, pass, info = "") => { results.push(`${pass ? "OK  " : "FAIL"} | ${name} | ${info}`); };
async function call(token, method, path, body, isForm) {
  const r = await fetch(base + path, { method, headers: { Authorization: `Bearer ${token}`, ...(body && !isForm ? { "content-type": "application/json" } : {}) }, body: isForm ? body : body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
}
const A = await user();
await call(A, "GET", "/api/shop");
let r = await call(A, "POST", "/api/demo/seed"); ok("Mở sổ mẫu", r.status === 200, JSON.stringify(r.body));
r = await call(A, "GET", "/api/cash"); ok("Ngăn kéo ảo", r.status === 200 && r.body.total === 4200000, `${r.body.sentence} | dành NCC ${r.body.reserveForSuppliers} vốn ${r.body.capital} lời ${r.body.profitEstimate}`);
r = await call(A, "GET", "/api/profit"); ok("Lời lỗ tháng", r.status === 200 && r.body.profit === 6300000, r.body.sentence);
r = await call(A, "POST", "/api/ai/ask-buy", { question: "Nhập thêm 8 triệu bánh kẹo Tết được không?" });
ok("Hỏi trước khi nhập hàng", r.status === 200 && r.body.verdict !== "yes", `${r.body.verdict} · ${r.body.headline} · gợi ý ${r.body.suggestedAmount} · AI=${r.body.usedAi} · ${(r.body.reasons||[]).join(" / ")}`);
r = await call(A, "POST", "/api/incoming", { amount: 330000, memo: "GOC PHO TT" });
ok("Giả lập tiền về (rõ)", r.status === 200 && r.body.confident, `${r.body.candidates?.map(c=>c.name+":"+c.score).join(", ")}`);
const inc = r.body;
r = await call(A, "POST", `/api/incoming/${inc.id}/confirm`, { customerId: inc.candidates?.[0]?.customerId });
ok("Xác nhận gạch sổ", r.status === 200 && r.body.entry?.source === "bank", `entry ${r.body.entry?.amount}`);
r = await call(A, "GET", "/api/reports"); ok("Chưa thu sau gạch sổ", r.body.totalOutstanding === 400000, `${r.body.totalOutstanding}`);
r = await call(A, "POST", "/api/incoming", { amount: 150000, memo: "CK" }); ok("Tiền về không rõ", r.status === 200 && !r.body.confident, `${r.body.candidates?.length} lựa chọn`);
r = await call(A, "GET", "/api/weekly"); ok("Tóm tắt tuần", r.status === 200 && Array.isArray(r.body.dueSoon), `thu ${r.body.collected} · sắp đến hạn ${r.body.dueSoon?.length} · chú ý ${r.body.attention?.length}`);
r = await call(A, "POST", "/api/import", { lines: [{ partyName: "Tiệm hoa Mai Vàng", role: "customer", kind: "credit", amount: 85000 }, { partyName: "Nhà phân phối mì Sao Mai", role: "supplier", kind: "purchase", amount: 200000, dueDate: "2026-12-20" }] });
ok("Nhập từ ảnh → sổ", r.status === 200 && r.body.createdEntries === 2, JSON.stringify(r.body).slice(0, 80));
r = await call(A, "GET", "/api/customers?q=tiem%20hoa%20mai"); ok("Tìm không dấu khách mới nhập", r.status === 200 && r.body.some(c => c.name === "Tiệm hoa Mai Vàng"), `${r.body.length} kết quả`);

// Scan: render a delivery note to PNG, send to vision.
const browser = await chromium.launch({ channel: "chrome" }); const page = await browser.newPage({ viewport: { width: 700, height: 520 } });
await page.setContent(`<div style="font:22px Arial;padding:24px;background:#fffdf5"><b>PHIẾU GIAO HÀNG</b><br>Nhà phân phối mì Sao Mai<br>Khách: Tạp hóa Phú Lộc<br><table style="font:20px Arial;margin:12px 0" cellpadding="6"><tr><td>Mì Hảo Hảo thùng</td><td>3</td><td>360.000</td></tr><tr><td>Mì Omachi thùng</td><td>2</td><td>280.000</td></tr><tr><td>Mì ly Modern</td><td>1</td><td>130.000</td></tr><tr><td>Phở gói</td><td>1</td><td>80.000</td></tr></table><b>Tổng cộng: 850.000đ</b><br>Hạn thanh toán: 05/12/2026</div>`);
const png = await page.screenshot(); await browser.close();
const fd = new FormData(); fd.append("kind", "invoice"); fd.append("image", new Blob([png], { type: "image/png" }), "invoice.png");
r = await call(A, "POST", "/api/ai/scan", fd, true);
const l = r.body.lines?.[0];
ok("Chụp hóa đơn (AI đọc ảnh)", r.status === 200 && l?.amount === 850000, `${r.status} ${r.status!==200?JSON.stringify(r.body):""} ${l?.partyName} · ${l?.amount} · hạn ${l?.dueDate} · ${l?.items?.length} dòng · khớp NCC=${!!l?.partyId} · AI=${r.body.usedAi}`);

// Members: invite viewer, second user joins, viewer cannot write.
r = await call(A, "POST", "/api/members/invite", { role: "viewer", label: "Máy của con" }); ok("Tạo mã mời", r.status === 200 && /^\d{6}$/.test(r.body.code), "");
const code = r.body.code;
const B = await user(); await call(B, "GET", "/api/shop");
r = await call(B, "POST", "/api/members/join", { code }); ok("Máy 2 nhập mã", r.status === 200 && r.body.me?.role === "viewer", r.body.shop?.name ?? JSON.stringify(r.body));
r = await call(B, "GET", "/api/reports"); ok("Máy 2 xem cùng sổ", r.status === 200 && r.body.totalOutstanding > 0, `${r.body.totalOutstanding}`);
r = await call(B, "POST", "/api/incoming", { amount: 1000, memo: "x" }); ok("Chỉ xem không ghi được", r.status >= 400, `${r.status}`);
const C = await user(); await call(C, "GET", "/api/shop");
r = await call(C, "POST", "/api/members/join", { code }); ok("Mã đã dùng bị từ chối", r.status >= 400, `${r.status}`);
r = await call(C, "GET", "/api/reports"); ok("Người lạ không thấy sổ", r.body.totalOutstanding === 0, `${r.body.totalOutstanding}`);
console.log(results.join("\n"));
