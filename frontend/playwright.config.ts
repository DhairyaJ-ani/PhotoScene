import { defineConfig } from "@playwright/test";

/**
 * e2e config for the PhotoScene frontend — REAL wired stack
 * (workflow/tasks/photoscene-integration-001).
 *
 * Tests run against the frontend dev server on :3000, whose next.config.ts
 * rewrites proxy /api/* to the real backend on :3200, which in turn calls the
 * ai-service on :8000. Prerequisite: backend and ai-service already running
 * (this config manages only the frontend). An existing :3000 server is
 * reused; otherwise Playwright starts `npm run dev`.
 *
 * Supersedes the mock-era config (:3100 + `npm run serve` against the
 * frontend's own mock API routes, now deleted).
 */
export default defineConfig({
  testDir: "./e2e",
  // Must exceed the spec's READY_TIMEOUT_MS (150s) polling budget so a slow
  // first inference reports the spec's own diagnostic instead of a raw timeout.
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});