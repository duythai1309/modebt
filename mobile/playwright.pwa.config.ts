import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e-pwa",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:8096",
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
    permissions: ["microphone"],
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: {
    command:
      "EXPO_PUBLIC_APP_VARIANT=ai EXPO_PUBLIC_MOCK=1 EXPO_PUBLIC_MOCK_TRANSPORT=http EXPO_PUBLIC_WEB_BASE=/ai EXPO_PUBLIC_API_URL= EXPO_PUBLIC_SUPABASE_URL=https://pwa.supabase.test EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=public-test-key expo export -p web --output-dir .expo/e2e-pwa && node scripts/pwa-postprocess.mjs .expo/e2e-pwa && node scripts/serve-web.mjs .expo/e2e-pwa 8096 /ai",
    url: "http://127.0.0.1:8096/ai",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
