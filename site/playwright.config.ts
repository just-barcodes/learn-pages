import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL, trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The landing page is static HTML: generate it, then serve site/dist.
    command: `pnpm run build && vite preview --outDir dist --port ${PORT} --strictPort`,
    url: baseURL,
    // Never reuse a running server: it would skip the rebuild above.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
