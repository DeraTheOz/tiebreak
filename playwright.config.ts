import { defineConfig, devices } from "@playwright/test";

// Production build against a loopback-only synthetic provider; never reuses a real server.
export default defineConfig({
  testDir: "./tests/e2e", fullyParallel: false, workers: 1, retries: 0,
  use: { baseURL: "http://localhost:3210", trace: "off", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined } }],
  webServer: { command: "node tests/helpers/auth-browser-server.mjs", url: "http://localhost:3210", reuseExistingServer: false, timeout: 60000 },
});
