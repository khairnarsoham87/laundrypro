import { defineConfig } from "@playwright/test";

/*
 * Runs against a production build with its own database, so it never touches your data.
 * E2E_URL=https://... checks a demo site that is already online instead.
 */
const online = process.env.E2E_URL;
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [["list"]],
  use: { actionTimeout: 20_000, baseURL: online ?? "http://localhost:3100", channel: "chrome", contextOptions: { reducedMotion: "reduce" }, screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: online ? undefined : {
    command: "npm run db:demo && npm run start -- -p 3100",
    url: "http://localhost:3100/api/health",
    env: { LOCAL_DB: process.env.E2E_DB ?? ".data/e2e", DEMO_MODE: "1", DATABASE_URL: "", CRON_SECRET: "e2e-only" },
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
