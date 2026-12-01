import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testIgnore: "**/ai.spec.ts",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 8000 },
  use: {
    baseURL: "http://127.0.0.1:8084",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "EXPO_PUBLIC_MOCK=1 EXPO_PUBLIC_MOCK_MISHEARD=1 npm run export:web -- --output-dir .expo/e2e-web && node scripts/serve-web.mjs .expo/e2e-web 8084",
    url: "http://127.0.0.1:8084",
    timeout: 120000,
    reuseExistingServer: false,
  },
});
