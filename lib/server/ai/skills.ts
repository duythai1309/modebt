import { readFileSync } from "node:fs";
import type { PromptSkillName } from "@/lib/contracts";
// Literal paths are traced by Next into the serverless bundle; load once, no runtime cwd lookup.
const files = {
  reconcile_party: readFileSync(
    new URL("./skills/reconcile_party.md", import.meta.url),
    "utf8",
  ),
  business_advice: readFileSync(
    new URL("./skills/business_advice.md", import.meta.url),
    "utf8",
  ),
  ledger_cleanup: readFileSync(
    new URL("./skills/ledger_cleanup.md", import.meta.url),
    "utf8",
  ),
};
export const promptSkills = Object.entries(files).map(([name, text]) => ({
  name,
  description: text.match(/^description: (.+)$/m)![1],
}));
export function loadSkill(name: PromptSkillName) {
  return files[name];
}
export function skillTools(name: PromptSkillName) {
  return files[name]
    .match(/^tools: \[(.+)\]$/m)![1]
    .split(",")
    .map((s) => s.trim());
}
