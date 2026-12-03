import { defineConfig } from "@playwright/test";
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
  ],
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:8086",
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
  },
  webServer: {
    env: { EXPO_NO_DOTENV: "1" },
    command:
      "EXPO_PUBLIC_MOCK=1 npm run export:web:ai -- --output-dir .expo/e2e-ai && node scripts/serve-web.mjs .expo/e2e-ai 8086",
    url: "http://127.0.0.1:8086",
    timeout: 120000,
    reuseExistingServer: false,
  },
});
