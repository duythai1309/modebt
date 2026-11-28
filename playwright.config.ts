import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: { baseURL: "http://localhost:3101", trace: "retain-on-failure" },
  projects: [
    {
      name: "SME Desktop",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      },
    },
    {
      name: "SME Mobile",
      use: {
        ...devices["Pixel 7"],
        channel: "chrome",
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
      },
    },
  ],
  webServer: {
    command: "NEXT_PUBLIC_MOCK=1 npx next dev -p 3101",
    port: 3101,
    reuseExistingServer: true,
  },
  reporter: "list",
  outputDir: ".next/playwright-results",
});
