import { defineConfig } from "@playwright/test";

/**
 * e2e config for the PhotoScene frontend.
 *
 * Tests run against the PRODUCTION build served on :3100 (`npm run serve`),
 * because `next dev` on :3000 is occupied by a long-lived process with a
 * stale turbopack cache (see workflow log). If a server is already listening
 * on :3100 it is reused; otherwise Playwright starts one — which requires
 * `npm run build` to have been run first.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3100",
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
  webServer: {
    command: "npm run serve",
    url: "http://localhost:3100",
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});