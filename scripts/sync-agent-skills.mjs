import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../lib/server/ai/", import.meta.url);
const names = ["reconcile_party", "business_advice", "ledger_cleanup"];
const content = Object.fromEntries(
  names.map((name) => [
    name,
    readFileSync(new URL(`skills/${name}.md`, root), "utf8"),
  ]),
);
const output =
  "// Generated from skills/*.md by scripts/sync-agent-skills.mjs. Do not edit.\nexport const SKILL_CONTENT = " +
  JSON.stringify(content, null, 2) +
  " as const;\n";
const target = new URL("skills-content.ts", root);
if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== output)
    throw new Error(
      "Bundled skills are stale; run node scripts/sync-agent-skills.mjs",
    );
} else writeFileSync(target, output);
