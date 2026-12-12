import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({test:{include:["eval/sim/ocr-models-codex.run.test.ts"],environment:"node",testTimeout:86_400_000,fileParallelism:false},resolve:{alias:{"@":path.resolve(process.cwd(),".")}}});
