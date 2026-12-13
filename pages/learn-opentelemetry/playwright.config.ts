import { defineConfig, devices } from "@playwright/test";

const PORT = 5173;
const baseURL = `http://localhost:${PORT}`;
// The visual tests screenshot the production build, the files that are deployed.
const PREVIEW_PORT = 4173;
const previewURL = `http://localhost:${PREVIEW_PORT}`;

const devServer = {
  command: `corepack pnpm run dev --port ${PORT}`,
  url: baseURL,
  reuseExistingServer: !process.env.CI,
  timeout: 60_000,
};

const previewServer = {
  // Playwright kills the server without letting Vite remove its process lock, and
  // in the CI container the dead process lingers. --strictPort already stops a
  // second server on the same port.
  command: `corepack pnpm run build && corepack pnpm exec vite preview --port ${PREVIEW_PORT} --strictPort --bypass-lock`,
  url: previewURL,
  // Never reuse a running server: it would skip the rebuild.
  reuseExistingServer: false,
  timeout: 120_000,
};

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
        baseURL: previewURL,
        // Without this, Chromium sometimes places a run of glyphs a fraction of a pixel apart between runs.
        launchOptions: { args: ["--disable-font-subpixel-positioning"] },
      },
    },
  ],
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  expect: { toHaveScreenshot: { maxDiffPixels: 100 } },
  // Playwright starts every webServer on every run, whatever --project selects.
  // test:visual sets VISUAL_TESTS=1, so each run starts only the server it uses.
  webServer: process.env.VISUAL_TESTS ? previewServer : devServer,
});
