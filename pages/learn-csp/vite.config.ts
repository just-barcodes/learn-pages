/// <reference types="vitest/config" />
import { createHash } from "node:crypto";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

// The page practises what it teaches: the production build ships this policy in a <meta> element.
// INLINE_HASHES becomes one hash per inline <script> in the built HTML (the pre-paint theme
// script). The dev server gets no policy, because Vite injects inline scripts for hot reload.
const INLINE_HASHES = "{inline-hashes}";
const PAGE_POLICY_TEMPLATE = [
  "default-src 'none'",
  `script-src 'self' ${INLINE_HASHES}`,
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
  "trusted-types 'none'",
].join("; ");

function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        // Every <script> without src, whatever its other attributes. The HTML parser turns
        // CRLF into LF before the browser hashes the text, so do the same here.
        const INLINE_SCRIPT_PATTERN = /<script\b(?![^>]*\ssrc\s*=)[^>]*>([\s\S]*?)<\/script>/g;
        const hashSources = [...html.matchAll(INLINE_SCRIPT_PATTERN)].map(([, body]) => {
          const text = body.replace(/\r\n?/g, "\n");
          return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
        });
        return {
          html,
          tags: [
            {
              tag: "meta",
              attrs: {
                "http-equiv": "Content-Security-Policy",
                content: PAGE_POLICY_TEMPLATE.replace(INLINE_HASHES, hashSources.join(" ")),
              },
              injectTo: "head-prepend",
            },
          ],
        };
      },
    },
  };
}

export default defineConfig({
  // Relative base: the same build works under any path, at the root or in a sub-folder.
  base: "./",
  plugins: [react(), contentSecurityPolicy()],
  // Never inline assets as data: URLs; font-src 'self' would block them.
  build: { assetsInlineLimit: 0 },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
