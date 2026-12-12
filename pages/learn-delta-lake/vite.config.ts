/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Vitest config lives here too (test field) so the domain has one source of truth.
export default defineConfig({
  // Relative base: the same build works under any path, at the root or in a sub-folder.
  base: "./",
  plugins: [react()],
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
