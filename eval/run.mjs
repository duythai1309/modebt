import { datasetDirectory, dateTokens, substitute, flattenActions, ambiguitySafe } from "./set-options.mjs";
import { norm, compare, editDistance } from "./scoring.mjs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd(), true);
const { createClient } = require("@supabase/supabase-js");
const root = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2),
  option = (name, def) =>
    args.includes(name) ? args[args.indexOf(name) + 1] : def;
const suite = option("--suite", "all"),
  base = option("--base", "http://127.0.0.1:3109"),
  set = option("--set", null);
// Round 12 Track C: text AI + multi-turn suites live in eval/text.mjs.
const text = await import("./text.mjs");
if (suite === "text" || text.TEXT_SUITES.includes(suite)) {
  await text.main(args);
  process.exit(0);
}
for (const s of suite === "all" ? ["ocr","voice","agent"] : [suite]) datasetDirectory(root,s,set);
if (!["all", "ocr", "voice", "agent"].includes(suite))
  throw Error("suite must be ocr, voice, agent or all");
const auth = async () => {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false } },
  );
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  return data.session.access_token;
};
let owner = await auth();
const request = async (route, body, token = owner) => {
  const t = performance.now();
  const res = await fetch(base + "/api/" + route, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(300000),
  });
  const value = await res.json();
  if (!res.ok) throw Error(res.status + " " + JSON.stringify(value));
  return { value, ms: performance.now() - t };
};
await request("demo/seed", {});
let viewer, viewerFlight;
const getViewer = () => {
  if (viewer) return Promise.resolve(viewer);
  if (viewerFlight) return viewerFlight;
  viewerFlight = (async () => {
    const invite = (await request("members/invite", { role: "viewer", label: "Eval viewer" })).value;
    const token = await auth();
    await request("members/join", { code: invite.code }, token);
    viewer = token;
    return token;
  })().finally(() => { viewerFlight = undefined; });
  return viewerFlight;
};
const flattenAgent = (v, expectedTool) => {
  const a = v.actions?.[0],
    e = a?.entry;
  return {
    tool: v.toolsUsed?.includes(expectedTool) ? expectedTool : v.toolsUsed?.[0],
    actionKind: a?.kind,
    partyName:
      e?.partyName ??
      a?.promise?.customerName ??
      a?.reminder?.customerName ??
      a?.party?.name ??
      v.cards?.find((c) => c.type === "party")?.party.name,
    amount: e?.amount ?? a?.promise?.amount,
    entryKind: e?.kind,
    kind: e?.kind,
    dueDate: e?.dueDate ?? a?.promise?.dueDate,
    cardType: v.cards?.[0]?.type,
    actionCount: v.actions?.length,
    actions: flattenActions(v),
    ambiguitySafe: ambiguitySafe(v),
  };
};
const rows = [];
for (const name of suite === "all" ? ["ocr", "voice", "agent"] : [suite]) {
  const dir = datasetDirectory(root, name, set);
  const cases =
    name === "agent"
      ? JSON.parse(await fs.readFile(path.join(dir, "cases.json"), "utf8"))
      : await Promise.all(
          (await fs.readdir(dir).catch(() => []))
            .filter((f) => f.endsWith(".json"))
            .map(async (f) => ({
              ...JSON.parse(await fs.readFile(path.join(dir, f), "utf8")),
              id: f.slice(0, -5),
            })),
        );
  const only = option("--only", null),
    conc = Math.max(1, Number(option("--concurrency", "1")));
  const todo = only ? cases.filter((c) => new RegExp(only).test(c.id)) : cases;
  const runCase = async (c) => {
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date());
    c = substitute(c, dateTokens(today));
    const start = performance.now();
    try {
      let result,
        docChecks = [],
        checks = [],
        wer,
        cer;
      if (name === "agent") {
        const text = c.text.replaceAll(
          "{today}",
          new Intl.DateTimeFormat("sv-SE", {
            timeZone: "Asia/Ho_Chi_Minh",
          }).format(new Date()),
        );
        result = await request(
          "ai/agent",
          { messages: [...(c.history ?? []), { role: "user", text }], source: "text" },
          c.tags?.includes("viewer") ? await getViewer() : owner,
        );
        checks = compare(flattenAgent(result.value, c.expect.tool), c.expect);
      } else {
        const files = await fs.readdir(dir),
          file = files.find(
            (f) => f.startsWith(c.id + ".") && !f.endsWith(".json"),
          );
        if (!file) throw Error("Missing media");
        const form = new FormData();
        form.set(
          name === "ocr" ? "image" : "audio",
          new Blob([await fs.readFile(path.join(dir, file))], {
            type:
              name === "ocr"
                ? file.endsWith(".png")
                  ? "image/png"
                  : "image/jpeg"
                : "audio/mp4",
          }),
          file,
        );
        if (name === "ocr") {
          form.set("kind", c.kind);
          result = await request("ai/scan", form);
          const doc = result.value.doc;
          docChecks = doc?.checks ?? [];
          const actual = doc
            ? {
                ...doc,
                checks: Object.fromEntries(
                  doc.checks.map((c) => [c.rule, c.ok]),
                ),
              }
            : result.value.lines;
          checks = compare(actual, c.expect, "", c.match);
        } else {
          const transcript = await request("ai/transcribe", form);
          const text = transcript.value.text;
          const a = norm(text),
            b = norm(c.transcript);
          cer = editDistance(a, b) / Math.max(1, b.length);
          const words = (s) =>
            s
              .toLowerCase()
              .replace(/[.,!?]/g, "")
              .split(/\s+/);
          wer =
            editDistance(words(text), words(c.transcript)) /
            Math.max(1, words(c.transcript).length);
          result = await request("ai/agent", {
            messages: [...(c.history ?? []), { role: "user", text }],
            source: "voice",
          });
          result.ms += transcript.ms;
          result.value.modelCalls = (result.value.modelCalls ?? 0) + 1;
          checks = compare(flattenAgent(result.value, c.expect.tool), c.expect);
        }
      }
      rows.push({
        suite: name,
        set,
        tags: c.tags ?? [],
        id: c.id,
        ms: result.ms,
        checks,
        wer,
        cer,
        modelCalls: result.value.modelCalls ?? null,
        docChecks,
        pass: checks.every((c) => c.ok),
      });
    } catch (e) {
      rows.push({
        suite: name,
        set,
        tags: c.tags ?? [],
        id: c.id,
        ms: performance.now() - start,
        pass: false,
        error: e.message,
        checks: [],
      });
    }
    const row = rows.findLast((r) => r.suite === name && r.id === c.id);
    console.log(name, c.id, row.pass ? "PASS" : "FAIL", Math.round(row.ms) + "ms");
  };
  for (let i = 0; i < todo.length; i += conc) {
    // Rotate only between completed batches, never underneath concurrent cases.
    if (i > 0 && Math.floor(i / 20) !== Math.floor((i - conc) / 20)) {
      owner = await auth(); viewer = undefined; await request("demo/seed", {});
    }
    await Promise.all(todo.slice(i, i + conc).map(runCase));
  }
}
await fs.mkdir(path.join(root, "results"), { recursive: true });
const timestamp = new Date().toISOString().replaceAll(":", "-");
await fs.writeFile(
  path.join(root, "results", timestamp + "-" + suite + (set ? "-" + set : "") + ".json"),
  JSON.stringify(rows, null, 2),
);
let report =
  "# Modebt AI eval\n\n" + new Date().toISOString() + " · " + base + (set ? " · set=" + set : "") + "\n\n";
for (const name of [...new Set(rows.map((r) => r.suite))]) {
  const group = rows.filter((r) => r.suite === name),
    fields = group.flatMap((r) => r.checks),
    times = group.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (n) => (n * 100).toFixed(2) + "%";
  const metric = (label, values) =>
    values.length
      ? label +
        " " +
        (values.reduce((a, b) => a + b, 0) / values.length).toFixed(4) +
        ". "
      : "";
  report +=
    "## " +
    name +
    "\n\n" +
    group.filter((r) => r.pass).length +
    "/" +
    group.length +
    " cases pass. Field accuracy " +
    pct(fields.filter((f) => f.ok).length / Math.max(1, fields.length)) +
    ". Request errors " +
    group.filter((r) => r.error).length +
    ". Latency p50 " +
    Math.round(times[Math.ceil(times.length * 0.5) - 1]) +
    " ms, p95 " +
    Math.round(times[Math.ceil(times.length * 0.95) - 1]) +
    " ms. " +
    metric(
      "WER",
      group.map((r) => r.wer).filter((n) => n !== undefined),
    ) +
    metric(
      "CER",
      group.map((r) => r.cer).filter((n) => n !== undefined),
    ) +
    "\n\n";
  const ck = group.flatMap((r) => r.docChecks ?? []);
  if (ck.length)
    report +=
      "Checks OK " + pct(ck.filter((c) => c.ok).length / ck.length) + ".\n\n";
  report +=
    "Model calls " +
    group.reduce((n, r) => n + (r.modelCalls ?? 0), 0) +
    " (unknown count in " +
    group.filter((r) => r.modelCalls === null).length +
    " successful responses).\n\n";
  for (const r of group.filter((r) => !r.pass))
    report +=
      "- " +
      r.id +
      ": " +
      (r.error ??
        r.checks
          .filter((c) => !c.ok)
          .map((c) => c.field)
          .join(", ")) +
      "\n";
}
await fs.writeFile(path.join(root, "results", "latest.md"), report.replace(/^[ \t]+$|[ \t]+$/gm, ""));
console.log(report);
