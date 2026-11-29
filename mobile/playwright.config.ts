import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 8000 },
  use: {
    baseURL: "http://127.0.0.1:8082",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "EXPO_PUBLIC_MOCK=1 npm run export:web && node scripts/serve-web.mjs",
    url: "http://127.0.0.1:8082",
    timeout: 120000,
    reuseExistingServer: !process.env.CI,
  },
});
