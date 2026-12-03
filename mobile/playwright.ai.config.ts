import { defineConfig } from "@playwright/test";
const port = Number(process.env.AI_TEST_PORT ?? 8095);
export default defineConfig({
  testDir: ".",
  testMatch: [
    "e2e/ai.spec.ts",
    "e2e-ai/smoke.spec.ts",
    "e2e-ai/redesign.spec.ts",
    "e2e-ai/ask-back.spec.ts",
    "e2e-ai/history.spec.ts",
    "e2e-ai/wide.spec.ts",
    "e2e-ai/composer.spec.ts",
    "e2e-ai/thinking.spec.ts",
    "e2e-ai/session-sync.spec.ts",
    "e2e-ai/install-guide.spec.ts",
  ],
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
  },
  webServer: {
    env: { EXPO_NO_DOTENV: "1" },
    command:
      `EXPO_PUBLIC_MOCK=1 EXPO_PUBLIC_WEB_BASE=/ai npm run export:web:ai -- --output-dir .expo/e2e-ai && node scripts/pwa-postprocess.mjs .expo/e2e-ai && node scripts/serve-web.mjs .expo/e2e-ai ${port} /ai`,
    url: `http://127.0.0.1:${port}/ai/`,
    timeout: 120000,
    reuseExistingServer: false,
  },
});
