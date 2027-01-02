import { defineConfig } from "@playwright/test";


const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:8080";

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
    baseURL,
    // I18N-1b: the app defaults to Tagalog; these tests read English, so they pin it.
    storageState: {
      cookies: [{ name: "openow_lang", value: "en", domain: new URL(baseURL).hostname, path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" }],
      origins: [],
    },
    trace: process.env.CI ? "on-first-retry" : "retain-on-failure",
    // UI87-5: axe reads the settled page, not one caught mid-entrance (reduced
    // motion makes view transitions and admin motion instant, others a short fade).
    contextOptions: { reducedMotion: "reduce" },
  },
});
