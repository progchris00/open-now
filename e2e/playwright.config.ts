import { defineConfig } from "@playwright/test";


export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  outputDir: "test-results",
  // Remove the test data the run made (F2).
  globalTeardown: "./tests/teardown.ts",
  reporter: process.env.CI ? "github" : "list",
  // UI10-9: one retry on CI, with a trace of the first retry kept as evidence.
  // A test that only passes on retry is still reported as flaky.
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL:
      process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:8080",
    trace: process.env.CI ? "on-first-retry" : "retain-on-failure",
    // UI87-5: axe reads the settled page, not one caught mid-entrance (reduced
    // motion makes view transitions and admin motion instant, others a short fade).
    contextOptions: { reducedMotion: "reduce" },
  },
});
