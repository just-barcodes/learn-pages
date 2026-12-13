import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL, trace: "on-first-retry" },
  projects: [
    { name: "e2e", testDir: "./tests/e2e", use: { ...devices["Desktop Chrome"] } },
    // Screenshot comparison, one test at a time. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
    {
      name: "visual",
      testDir: "./tests/visual",
      retries: 0,
      workers: 1,
      use: {
        ...devices["Desktop Chrome"],
        // Without this, Chromium sometimes places a run of glyphs a fraction of a pixel apart between runs.
        launchOptions: { args: ["--disable-font-subpixel-positioning"] },
      },
    },
  ],
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  expect: { toHaveScreenshot: { maxDiffPixels: 100 } },
  webServer: {
    // The landing page is static HTML: generate it, then serve site/dist.
    // See the page configs: a killed preview leaves a Vite process lock behind.
    command: `corepack pnpm run build && vite preview --outDir dist --port ${PORT} --strictPort --bypass-lock`,
    url: baseURL,
    // Never reuse a running server: it would skip the rebuild above.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
