# CORS, explained

An interactive, single-page guide to Cross-Origin Resource Sharing: what CORS is, why
it exists, and exactly how to fix the errors it produces.

Built with [Vite](https://vite.dev), [React 19](https://react.dev), and TypeScript. All
content lives in one typed data module (`src/data/cors.ts`); the interactive pieces (the
request-flow animation and the live header playground) are plain React components.

## Getting started

```bash
pnpm install
pnpm run dev        # start the dev server
```

## Scripts

| Command                | Description                                                                     |
| ---------------------- | ------------------------------------------------------------------------------- |
| `pnpm run dev`         | Start the Vite dev server with HMR                                              |
| `pnpm run build`       | Type-check (`tsc -b`) and build to `dist/`                                      |
| `pnpm run preview`     | Preview the production build locally                                            |
| `pnpm run lint`        | Run oxlint (`pnpm run lint:fix` to autofix)                                     |
| `pnpm run format`      | Format with Prettier (`pnpm run format:check` only checks)                      |
| `pnpm run test`        | Unit tests (Vitest)                                                             |
| `pnpm run test:e2e`    | Browser tests (Playwright)                                                      |
| `pnpm run test:visual` | Screenshot comparison (Playwright; Docker image only, see docs/visual-tests.md) |

Run `pnpm exec playwright install chromium` once before the first `pnpm run test:e2e`.

## Structure

```
src/
  data/cors.ts              # all content: nav, flow scenarios, headers, gotchas, links
  logic/                    # playground verdict and hash routing, unit tested
  components/
    Sidebar.tsx             # section navigation (drives hash routing)
    sections/               # one component per section of the guide
      Hero, SameOrigin, WhyItExists, BrowserVsCurl,
      SimpleVsPreflight, Options, RequestFlow (interactive),
      HeaderDocs, Playground (interactive), ServerSetup,
      Diagnose, Gotchas
  styles/
    tokens.css              # design tokens (colors, fonts, layout)
    ui.css                  # shared content primitives (cards, callouts, code, badges)
    global.css              # base styles
```

Navigation is hash-based, so each section is deep-linkable (e.g. `#headers`) and the
browser back button works.

Light and dark themes use a Selenized-inspired palette. The preference follows the
system setting until the toggle (top-right) is used, after which the explicit choice is
stored in `localStorage`. An inline script in `index.html` applies it before first paint
to avoid a flash.

## Deployment

This page is checked, built and deployed by the workflows in the repository root,
together with the other pages. The Vite `base` is `./` (relative), so the build works
from any sub-path.

Dependencies are kept current by the Dependabot config in the repository root.

## Attribution

Content and visual design are re-implemented from an original "CORS Explained" design
prototype. This repository is an independent, from-scratch React implementation of that
material.
