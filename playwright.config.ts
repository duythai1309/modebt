import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  use: { baseURL: "http://localhost:3101", trace: "retain-on-failure" },
  projects: [
    {
      name: "Mobile Chrome",
      use: {
        ...devices["Pixel 7"],
        channel: "chrome",
        deviceScaleFactor: 1,
        viewport: { width: 360, height: 780 },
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
