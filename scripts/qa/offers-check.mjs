// Real-backend check of MoMo offers in Hỏi AI and GET /api/offers. Usage: node --env-file=.env.local scripts/qa/offers-check.mjs [base]
import { createClient } from "@supabase/supabase-js";
const base = process.argv[2] ?? "http://localhost:3100";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
const T = (await sb.auth.signInAnonymously()).data.session.access_token;
const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { Authorization: `Bearer ${T}`, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return [r.status, await r.json().catch(() => null)]; };
await call("GET", "/api/shop"); await call("POST", "/api/demo/seed");
const [s0, o] = await call("GET", "/api/offers");
console.log(`GET /api/offers ${s0}: ${(o ?? []).map(x => `${x.name} ${x.amount} · ${x.headline}`).join(" | ") || "(trống)"}`);
const history = [];
for (const q of ["Nhập thêm 8 triệu bánh kẹo Tết được không?", "Nếu tôi vẫn muốn nhập hàng thì sao", "Tiền dư trong ngăn kéo nên làm gì?", "Tháng này tiệm lời bao nhiêu?"]) {
  history.push({ role: "user", content: q });
  const [s, r] = await call("POST", "/api/ai/chat", { messages: history });
  const bad = /\bnợ\b|lãi suất \d|\d+ ?%|duyệt|khoản vay/i.test(r?.answer ?? "");
  console.log(`\n${s === 200 && !bad ? "OK  " : "FAIL"} Q: ${q}\n  A: ${r?.answer}\n  offers: ${(r?.offers ?? []).map(x => `[${x.name} ${x.amount}] ${x.headline} — ${x.reasons.join(" / ")} (${x.note})`).join(" || ") || "-"} · askBuy=${r?.askBuy?.verdict ?? "-"} · AI=${r?.usedAi}`);
  if (r?.answer) history.push({ role: "assistant", content: r.answer });
}
