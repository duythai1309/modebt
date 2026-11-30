import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "phone-auth.spec.ts",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://localhost:3102",
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node e2e/phone-auth-fixture.mjs",
      url: "http://127.0.0.1:3114/health",
      reuseExistingServer: false,
    },
    {
      command:
        "NEXT_PUBLIC_MOCK=0 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3114 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=phone-e2e-public npx next dev -p 3102",
      url: "http://localhost:3102/login",
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
  outputDir: ".next/phone-playwright-results",
});
