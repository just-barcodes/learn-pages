import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { baseURL, trace: "on-first-retry" },
  projects: [{ name: "e2e", testDir: "./tests/e2e", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // The root page is static HTML: generate it, then serve site/dist.
    // See the page configs: a killed preview leaves a Vite process lock behind.
    command: `corepack pnpm run build && vite preview --outDir dist --port ${PORT} --strictPort --bypass-lock`,
    url: baseURL,
    // Never reuse a running server: it would skip the rebuild above.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
