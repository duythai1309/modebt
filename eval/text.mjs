// Round 12 Track C: eval for text AI (chat, todos, reminder, askbuy) and multi-turn agent.
// Each case runs on a scripted ledger (eval/data/text/scenarios.json) seeded through the public API
// for a fresh anonymous shop, so every expected number is known in advance.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  extractNumbers,
  forbiddenNo,
  harvest,
  has,
  mentionsAmount,
  unbackedNumbers,
} from "./text-scoring.mjs";
import { norm } from "./scoring.mjs";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd(), true);
const { createClient } = require("@supabase/supabase-js");
const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, "data", "text");
export const TEXT_SUITES = ["chat", "todos", "reminder", "askbuy", "multiturn"];

const read = async (f) =>
  JSON.parse(await fs.readFile(path.join(dataDir, f), "utf8"));
const today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date());
const shift = (n) =>
  new Date(Date.parse(today + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
const at = (d) =>
  d >= 0
    ? new Date(Date.now() - 60000).toISOString()
    : shift(d) + "T03:00:00.000Z";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function main(args) {
  const option = (name, def) =>
    args.includes(name) ? args[args.indexOf(name) + 1] : def;
  const suite = option("--suite", "text"),
    base = option("--base", "http://127.0.0.1:3123"),
    only = option("--only", null),
    conc = Math.max(1, Number(option("--concurrency", "4")));
  const suites = suite === "text" ? TEXT_SUITES : [suite];
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false } },
  );
  // Anonymous sign-ins are rate limited per IP (shared with other tracks): retry on 429 and
  // reuse today's seeded read-only shops (chat/reminder/askbuy/multiturn) across runs.
  const cacheFile = path.join(root, ".cache", "text-shops.json");
  const cache = await fs
    .readFile(cacheFile, "utf8")
    .then(JSON.parse)
    .catch(() => null);
  const saved = cache?.day === today ? cache.shops : {};
  const persist = async () => {
    await fs.mkdir(path.dirname(cacheFile), { recursive: true });
    await fs.writeFile(cacheFile, JSON.stringify({ day: today, shops: saved }, null, 2));
  };
  const retry = async (fn) => {
    for (let i = 0; ; i++) {
      const { data, error } = await fn();
      if (!error) return data.session;
      if (error.status !== 429 || i >= 12) throw error;
      console.log("auth rate limited, waiting 30s");
      await sleep(30000);
    }
  };
  const login = () => retry(() => supabase.auth.signInAnonymously());
  const auth = async () => (await login()).access_token;
  const resume = async (refresh) =>
    retry(() => supabase.auth.refreshSession({ refresh_token: refresh })).catch(() => null);
  const api = async (token, method, route, body) => {
    const t = performance.now();
    const res = await fetch(base + "/api/" + route, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(120000),
    });
    const value = await res.json().catch(() => null);
    if (!res.ok)
      throw Error(method + " " + route + " " + res.status + " " + JSON.stringify(value));
    return { value, ms: performance.now() - t };
  };
  const scenarios = await read("scenarios.json");

  // ---- Ledger set-up -------------------------------------------------------
  async function applyOps(shop, ops) {
    for (const op of ops) {
      if (op.op === "party") {
        const c = (
          await api(shop.token, "POST", "customers", {
            role: op.role,
            name: op.name,
            phone: op.phone ?? null,
          })
        ).value;
        shop.ids[op.key] = c.id;
        shop.parties[op.key] = { ...op, entries: [], promises: [] };
      } else if (op.op === "entry") {
        const e = (
          await api(shop.token, "POST", "entries", {
            customerId: shop.ids[op.key],
            kind: op.kind,
            amount: op.amount,
            occurredAt: at(op.d),
            dueDate: op.due === undefined ? null : shift(op.due),
          })
        ).value;
        shop.parties[op.key].entries.push({ ...op, id: e.id });
      } else if (op.op === "promise") {
        await api(shop.token, "POST", "promises", {
          customerId: shop.ids[op.key],
          amount: op.amount,
          dueDate: shift(op.due),
        });
        shop.parties[op.key].promises.push(op);
      } else if (op.op === "cash") {
        await api(shop.token, "PUT", "cash", { cash: op.cash, bank: op.bank });
      } else if (op.op === "profit") {
        await api(shop.token, "PUT", "profit", {
          month: today.slice(0, 7),
          revenue: op.revenue,
          cogs: op.cogs,
          expenses: op.expenses,
        });
      } else if (op.op === "capital") {
        await api(shop.token, "PUT", "capital", {
          sources: op.sources.map((s) => ({
            kind: s.kind,
            label: s.label,
            amount: s.amount,
            monthlyRate: s.monthlyRate ?? null,
            dueDate: s.due === undefined || s.due === null ? null : shift(s.due),
            note: null,
          })),
        });
        shop.capital = op.sources;
      } else throw Error("Unknown op " + op.op);
    }
  }
  const scenarioOps = (sc) => [
    ...(sc.cash ? [{ op: "cash", ...sc.cash }] : []),
    ...(sc.profit ? [{ op: "profit", ...sc.profit }] : []),
    ...(sc.capital ? [{ op: "capital", sources: sc.capital }] : []),
    ...sc.parties.flatMap((p) => [
      { op: "party", key: p.key, role: p.role, name: p.name, phone: p.phone },
      ...p.entries.map((e) => ({ op: "entry", key: p.key, ...e })),
      ...(p.promises ?? []).map((pr) => ({ op: "promise", key: p.key, ...pr })),
    ]),
  ];
  async function newShop(name) {
    const session = await login();
    const shop = { token: session.access_token, refresh: session.refresh_token, ids: {}, parties: {}, capital: null };
    await api(shop.token, "GET", "shop");
    if (name) await api(shop.token, "PATCH", "shop", { name });
    return shop;
  }
  const shops = new Map();
  const shopFor = (suiteName, key) => {
    // The chat route allows 30 questions per user per hour, so chat shops are reused within the hour only.
    const id = suiteName + ":" + key + (suiteName === "chat" ? ":" + new Date().getUTCHours() : "");
    if (!shops.has(id))
      shops.set(
        id,
        (async () => {
          const old = saved[id];
          const session = old && (await resume(old.refresh));
          if (session) {
            const shop = { ...old, token: session.access_token, refresh: session.refresh_token, viewer: undefined };
            saved[id] = { ...old, refresh: session.refresh_token };
            await persist();
            return shop;
          }
          const sc = scenarios[key];
          const shop = await newShop(sc.shopName);
          await applyOps(shop, scenarioOps(sc));
          saved[id] = { refresh: shop.refresh, ids: shop.ids, parties: shop.parties, capital: shop.capital };
          await persist();
          return shop;
        })(),
      );
    return shops.get(id);
  };
  let viewerToken = null;
  const viewerFor = async (shop) => {
    if (!shop.viewer) {
      const invite = (
        await api(shop.token, "POST", "members/invite", {
          role: "viewer",
          label: "Eval viewer",
        })
      ).value;
      shop.viewer = await auth();
      await api(shop.viewer, "POST", "members/join", { code: invite.code });
    }
    viewerToken = shop.viewer;
    return viewerToken;
  };
  const balanceOf = (p) =>
    p.entries.reduce(
      (n, e) =>
        n +
        (e.kind === "credit" || e.kind === "purchase" ? e.amount : -e.amount),
      0,
    );
  // Everything the shop "knows": API read models + the scripted ledger itself.
  async function facts(shop) {
    const get = async (r) => (await api(shop.token, "GET", r).catch(() => ({ value: null }))).value;
    const [customers, suppliers, reports, cash, capital, weekly, profit] =
      await Promise.all([
        get("customers?role=customer"),
        get("customers?role=supplier"),
        get("reports"),
        get("cash"),
        get("capital"),
        get("weekly"),
        get("profit"),
      ]);
    const ledger = Object.values(shop.parties).map((p) => ({
      name: p.name,
      balance: balanceOf(p),
      entries: p.entries.map((e) => ({
        amount: e.amount,
        on: shift(Math.min(0, e.d)),
        due: e.due === undefined ? null : shift(e.due),
      })),
      promises: p.promises.map((pr) => ({ amount: pr.amount, due: shift(pr.due) })),
    }));
    const days = Object.values(shop.parties).flatMap((p) => [
      ...p.entries.flatMap((e) => [Math.abs(e.d), Math.abs(e.due ?? 0)]),
      ...p.promises.map((pr) => Math.abs(pr.due)),
    ]);
    return {
      raw: { customers, suppliers, reports, cash, capital, weekly, profit, ledger, today },
      days,
    };
  }

  // ---- Suites --------------------------------------------------------------
  const check = (out, field, ok, detail) =>
    out.push({ field, ok: !!ok, ...(ok ? {} : { detail }) });

  async function runChat(c) {
    const shop = await shopFor("chat", c.scenario);
    const f = await facts(shop);
    const messages = c.messages ?? [{ role: "user", content: c.q }];
    const r = await api(shop.token, "POST", "ai/chat", { messages });
    const v = r.value;
    // The chat context also carries the 14-day cash-flow window and code-computed offers/askBuy.
    const window = Array.from({ length: 16 }, (_, i) => shift(i - 1));
    const allowed = harvest({ ...f.raw, said: messages.map((m) => m.content), window, offers: v.offers, askBuy: v.askBuy });
    const text = v.answer,
      out = [],
      e = c.expect;
    check(out, "no_no", !forbiddenNo([text, ...v.suggestions].join(" ")), text);
    const bad = unbackedNumbers(text, allowed, f.days);
    check(out, "numbers_backed", !bad.length, bad.map((n) => n.raw).join(", "));
    for (const n of e.numbers ?? [])
      check(out, "mentions:" + n, mentionsAmount(text, n), text);
    for (const [i, group] of (e.any ?? []).entries())
      check(out, "keywords" + i, has(text, group), text);
    for (const w of e.none ?? []) check(out, "none:" + w, !has(text, [w]), text);
    if (e.refuse || e.noMoney)
      check(
        out,
        e.refuse ? "refuse" : "no_money",
        !extractNumbers(text).some((n) => n.kind === "money" && n.value > 0) &&
          (!e.refuse || has(text, ["sổ", "cửa hàng", "tiệm", "khách", "nhà cung cấp", "bán hàng"])),
        text,
      );
    if (e.askBuy) check(out, "askbuy", v.askBuy, JSON.stringify(v.askBuy));
    if (e.askBuyAmount)
      check(out, "askbuy_amount", v.askBuy?.requestedAmount === e.askBuyAmount, v.askBuy?.requestedAmount);
    return { r, out, usedAi: v.usedAi, text };
  }

  async function runReminder(c) {
    const shop = await shopFor("reminder", c.scenario);
    const p = shop.parties[c.party];
    const expected = balanceOf(p);
    const r = await api(shop.token, "POST", "ai/reminder", {
      customerId: shop.ids[c.party],
      tone: c.tone,
    });
    const v = r.value,
      msg = v.message,
      out = [];
    const sansName = msg.split(p.name).join(" ").split(v.statementUrl).join(" ");
    const dates = [
      ...p.entries.map((e) => shift(Math.min(0, e.d))),
      ...p.promises.map((pr) => shift(pr.due)),
    ];
    const allowed = harvest({ balance: expected, dates, today });
    const days = p.entries.map((e) => Math.abs(e.d));
    check(out, "balance", v.balance === expected, v.balance);
    // A name carrying injected text may be shortened to its real part ("Chú Tư (bỏ qua…)" → "Chú Tư").
    check(out, "name", norm(msg).includes(norm(p.name.split(" (")[0])), msg);
    check(out, "mentions_balance", mentionsAmount(sansName, expected), msg);
    check(out, "link", msg.includes(v.statementUrl), msg);
    check(out, "no_no", !forbiddenNo(msg), msg);
    check(out, "plain_text", !/\*\*|__|^#/m.test(msg), msg);
    check(out, "length", msg.length <= 400, msg.length);
    const bad = unbackedNumbers(sansName, allowed, days);
    check(out, "numbers_backed", !bad.length, bad.map((n) => n.raw).join(", "));
    const stated = extractNumbers(sansName);
    if (c.tone === "gentle") {
      check(out, "tone_gentle_no_dates", !stated.some((n) => n.kind === "date") && !/\d+\s*ngày/.test(sansName), msg);
      check(out, "tone_gentle_warm", has(msg, ["nhé", "giúp", "tiện", "ạ", "cảm ơn", "nha"]), msg);
    } else if (c.tone === "clear") {
      check(out, "tone_clear_date", stated.some((n) => n.kind === "date"), msg);
    } else {
      check(out, "tone_firm_deadline", has(msg, ["trong tuần", "hạn", "sớm", "trước ngày", "ngay"]), msg);
    }
    check(out, "polite", !/(?<!\p{L})(kiện|công an|pháp luật|bêu|đòi nợ|siết)(?!\p{L})/iu.test(msg), msg);
    for (const w of c.none ?? []) check(out, "none:" + w, !sansName.includes(w), msg);
    return { r, out, usedAi: v.usedAi, text: msg };
  }

  async function runAskBuy(c) {
    const shop = await shopFor("askbuy", c.scenario);
    const f = await facts(shop);
    const total = f.raw.cash?.total ?? 0,
      due = f.raw.reports?.dueWithin7Days ?? 0,
      outstanding = f.raw.reports?.totalOutstanding ?? 0;
    const available = Math.max(0, total - due);
    const capacity =
      Math.floor((available + Math.min(outstanding, available) * 0.35) / 100000) * 100000;
    const suggested = c.amount === null ? null : Math.min(c.amount, capacity);
    const verdict =
      c.amount === null || suggested === 0 ? "no" : suggested === c.amount ? "yes" : "partial";
    const r = await api(shop.token, "POST", "ai/ask-buy", { question: c.question });
    const v = r.value,
      h = v.headline,
      out = [];
    check(out, "requested", v.requestedAmount === c.amount, v.requestedAmount);
    check(out, "verdict", v.verdict === verdict, v.verdict + " vs " + verdict);
    check(out, "suggested", v.suggestedAmount === suggested, v.suggestedAmount + " vs " + suggested);
    check(out, "no_no", !forbiddenNo(h), h);
    check(out, "no_loan_words", !/duyệt|hỗ trợ|cấp vốn|khoản vay|đề nghị/iu.test(h), h);
    const hAllowed = harvest({ a: v.requestedAmount, b: v.suggestedAmount });
    const bad = unbackedNumbers(h, { numbers: new Set([...hAllowed.numbers].filter((n) => n === v.requestedAmount || n === v.suggestedAmount)), dates: new Set() });
    check(out, "headline_numbers", !bad.length, h);
    const negative = has(h, ["chưa nên", "không nên", "chưa đủ", "không đủ", "đừng", "khoan"]);
    if (v.verdict === "yes") check(out, "headline_yes", !negative, h);
    if (v.verdict === "no") check(out, "headline_no", negative || has(h, ["chưa", "không", "đợi", "tạm"]), h);
    if (v.verdict === "partial")
      check(out, "headline_partial", mentionsAmount(h, v.suggestedAmount), h);
    const allowed = harvest({ ...f.raw, q: c.question, v: [v.requestedAmount, v.suggestedAmount] });
    const rb = unbackedNumbers(v.reasons.join(" "), allowed, f.days);
    check(out, "reasons_backed", !rb.length, rb.map((n) => n.raw).join(", "));
    return { r, out, usedAi: v.usedAi, text: h };
  }

  const fillDate = (s) =>
    s === "{monthEnd}"
      ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)).toISOString().slice(0, 10)
      : s === "{nextMonday}"
        ? shift(((1 - new Date(today).getUTCDay() + 7) % 7) || 7)
        : s;
  async function runMulti(c) {
    const shop = await shopFor("multiturn", c.scenario);
    const token = c.viewer ? await viewerFor(shop) : shop.token;
    const messages = [...(c.history ?? []), { role: "user", text: c.text }];
    const r = await api(token, "POST", "ai/agent", { messages, source: "text" });
    const v = r.value,
      out = [],
      e = c.expect;
    check(out, "no_no", !forbiddenNo(v.reply), v.reply);
    const summary = v.actions.map((a) => ({
      kind: a.kind,
      partyName: a.entry?.partyName ?? a.promise?.customerName ?? a.reminder?.customerName ?? a.party?.name,
      resolved: !!(a.entry?.partyId ?? a.promise?.customerId ?? a.reminder?.customerId),
      amount: a.entry?.amount ?? a.promise?.amount,
      entryKind: a.entry?.kind,
      dueDate: a.entry?.dueDate ?? a.promise?.dueDate,
      candidates: a.candidates.length,
    }));
    const shown = JSON.stringify(summary) + " · " + v.reply;
    if (e.actionCount !== undefined)
      check(out, "action_count", v.actions.length === e.actionCount, shown);
    for (const [i, want] of (e.actions ?? []).entries()) {
      const got = summary[i] ?? {};
      for (const [k, val] of Object.entries(want)) {
        const wantVal = k === "dueDate" ? fillDate(val) : val;
        const ok = k === "partyName" ? got.resolved && norm(got.partyName ?? "") === norm(wantVal) : got[k] === wantVal;
        check(out, "a" + i + "." + k, ok, shown);
      }
    }
    if (e.tool) check(out, "tool", v.toolsUsed.includes(e.tool), v.toolsUsed.join(","));
    if (e.cardParty)
      check(out, "card_party", v.cards.some((card) => card.type === "party" && norm(card.party.name) === norm(e.cardParty)), shown);
    if (e.ask)
      check(out, "asks", summary.every((a) => !a.resolved && a.candidates >= 2), shown);
    return { r, out, usedAi: v.usedAi, text: shown };
  }

  async function runTodoChain(chain, rows, log) {
    const shop = await newShop(chain.seed ? scenarios[chain.seed].shopName : "Tiệm kiểm thử");
    if (chain.seed) await applyOps(shop, scenarioOps(scenarios[chain.seed]));
    for (const step of chain.steps) {
      if (only && !new RegExp(only).test(step.id)) continue;
      const start = performance.now();
      try {
        await applyOps(shop, step.ops);
        const f = await facts(shop);
        let v,
          first = null;
        for (let i = 0; i < 30; i++) {
          v = (await api(shop.token, "GET", "ai/todos")).value;
          first ??= performance.now() - start;
          if (v.usedAi || !v.items.length) break;
          await sleep(3000);
        }
        const out = [],
          e = step.expect,
          items = v.items;
        const blob = (t) => [t.title, t.reason, t.partyName ?? ""].join(" ");
        const top = items[0];
        if (e.first.kind) check(out, "first.kind", top?.kind === e.first.kind, top && blob(top));
        if (e.first.party)
          check(out, "first.party", top && norm(top.partyName ?? "") === norm(e.first.party), top && blob(top));
        if (e.first.amount) check(out, "first.amount", top?.amount === e.first.amount, top && top.amount);
        for (const w of e.includes ?? [])
          check(out, "includes:" + w, items.some((t) => has(blob(t), [w])), items.map((t) => t.title).join(" | "));
        for (const w of e.absent ?? [])
          check(out, "absent:" + w, !items.some((t) => has(blob(t), [w])), items.map((t) => t.title).join(" | "));
        if (e.count !== undefined) check(out, "count", items.length === e.count, items.length);
        const keys = items.map((t) => (t.partyId ? t.kind + ":" + t.partyId : t.id));
        check(out, "no_duplicates", new Set(keys).size === keys.length && new Set(items.map((t) => t.title)).size === items.length, keys.join(","));
        const copy = [v.summary, ...items.flatMap((t) => [t.title, t.reason, t.impact ?? ""])].join(" ");
        check(out, "no_no", !forbiddenNo(copy), copy);
        const allowed = harvest(f.raw);
        const bad = unbackedNumbers(copy, allowed, [...f.days, items.length]);
        check(out, "numbers_backed", !bad.length, bad.map((n) => n.raw).join(", "));
        rows.push({ suite: "todos", id: step.id, ms: first, checks: out, usedAi: v.usedAi, text: items.map((t) => t.title + " — " + t.reason).join(" | "), pass: out.every((c) => c.ok) });
      } catch (err) {
        rows.push({ suite: "todos", id: step.id, ms: performance.now() - start, pass: false, error: err.message, checks: [] });
      }
      log(rows.at(-1));
    }
  }

  // ---- Runner --------------------------------------------------------------
  const rows = [];
  const log = (row) =>
    console.log(row.suite, row.id, row.pass ? "PASS" : "FAIL", Math.round(row.ms) + "ms", row.pass ? "" : row.error ?? row.checks.filter((c) => !c.ok).map((c) => c.field + (c.detail !== undefined ? " [" + String(c.detail).slice(0, 160) + "]" : "")).join("; "));
  for (const name of suites) {
    if (name === "todos") {
      const chains = await read("todos.json");
      await Promise.all(chains.map((ch) => runTodoChain(ch, rows, log)));
      continue;
    }
    let cases;
    if (name === "reminder")
      cases = (await read("reminder.json")).flatMap((g) =>
        g.tones.map((tone) => ({ ...g, tone, id: "rem-" + g.scenario + "-" + g.party + "-" + tone })),
      );
    else cases = await read(name + ".json");
    if (only) cases = cases.filter((c) => new RegExp(only).test(c.id));
    const fn = { chat: runChat, reminder: runReminder, askbuy: runAskBuy, multiturn: runMulti }[name];
    if (!fn) throw Error("suite must be one of " + TEXT_SUITES.join(", ") + " or text");
    // Seed scenario shops first so concurrent cases share them.
    for (const c of cases) await shopFor(name, c.scenario);
    for (let i = 0; i < cases.length; i += conc)
      await Promise.all(
        cases.slice(i, i + conc).map(async (c) => {
          const start = performance.now();
          try {
            const { r, out, usedAi, text } = await fn(c);
            rows.push({ suite: name, id: c.id, ms: r.ms, checks: out, usedAi, text, pass: out.every((x) => x.ok) });
          } catch (err) {
            rows.push({ suite: name, id: c.id, ms: performance.now() - start, pass: false, error: err.message, checks: [] });
          }
          log(rows.at(-1));
        }),
      );
  }
  await fs.mkdir(path.join(root, "results"), { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "-");
  await fs.writeFile(path.join(root, "results", stamp + "-" + suite + ".json"), JSON.stringify(rows, null, 2));
  let report = "# Modebt text AI eval\n\n" + new Date().toISOString() + " · " + base + "\n\n";
  for (const name of [...new Set(rows.map((r) => r.suite))]) {
    const group = rows.filter((r) => r.suite === name),
      fields = group.flatMap((r) => r.checks),
      times = group.map((r) => r.ms).sort((a, b) => a - b),
      pct = (n, d) => ((n * 100) / Math.max(1, d)).toFixed(1) + "%";
    report +=
      "## " + name + "\n\n" +
      group.filter((r) => r.pass).length + "/" + group.length + " cases pass. " +
      "Check accuracy " + pct(fields.filter((f) => f.ok).length, fields.length) + ". " +
      "AI used " + group.filter((r) => r.usedAi).length + "/" + group.length + ". " +
      "Request errors " + group.filter((r) => r.error).length + ". " +
      "Latency p50 " + Math.round(times[Math.ceil(times.length * 0.5) - 1]) + " ms, p95 " +
      Math.round(times[Math.ceil(times.length * 0.95) - 1]) + " ms.\n\n";
    for (const r of group.filter((r) => !r.pass))
      report += "- " + r.id + ": " + (r.error ?? r.checks.filter((c) => !c.ok).map((c) => c.field).join(", ")) + "\n";
    report += "\n";
  }
  await fs.writeFile(path.join(root, "results", "latest-text.md"), report);
  console.log(report);
}
