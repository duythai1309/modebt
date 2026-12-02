import type { PromptSkillName } from "@/lib/contracts";
import { SKILL_CONTENT } from "./skills-content";
// Markdown is embedded by prebuild; the deployed function needs no filesystem access.
const files: Record<PromptSkillName, string> = SKILL_CONTENT;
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
