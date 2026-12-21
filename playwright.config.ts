import { defineConfig } from "@playwright/test";

// Smoke tests against the static export in out/. Locally they use the installed Chrome
// (no browser download); CI installs Playwright's Chromium.
export default defineConfig({
  testDir: "tests/e2e",
  use: {
    baseURL: "http://127.0.0.1:4173",
    ...(process.env.CI ? {} : { channel: "chrome" }),
  },
  webServer: {
    command: "node scripts/serve.mjs 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
  },
});
