import { randomUUID } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd(), false);
process.env.M06_CREATOR_ID = randomUUID();

export default defineConfig({
  testDir: "./tests/e2e-live",
  testMatch: "m06-live.spec.ts",
  workers: 1,
  retries: 0,
  timeout: 900_000,
  expect: { timeout: 30_000 },
  use: { baseURL: "http://localhost:3212", actionTimeout: 45_000, navigationTimeout: 90_000, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined } }],
  webServer: { command: "node tests/helpers/m06-live-server.mjs", url: "http://localhost:3212", reuseExistingServer: false, timeout: 60_000 },
});
