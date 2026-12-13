# Content Security Policy

An interactive guide to Content Security Policy for web developers who already know HTTP
headers and CORS. The core is a policy playground: edit a policy and see which scripts, styles,
requests and frames on a sample checkout page are allowed, blocked or reported, and why.

## Commands

Run from the repository root (see `AGENTS.md`). Before the first browser test, install
Chromium once: `corepack pnpm --dir pages/learn-csp exec playwright install chromium`.

```sh
corepack pnpm --filter learn-csp run dev        # http://localhost:5173
corepack pnpm --filter learn-csp run test       # unit tests for the policy logic
corepack pnpm --filter learn-csp run test:e2e   # browser tests
corepack pnpm --filter learn-csp run build      # production build in dist/
corepack pnpm --filter learn-csp run test:visual # screenshots, in the CI Docker image only
corepack pnpm --filter learn-csp run typecheck
corepack pnpm --filter learn-csp run lint
corepack pnpm --filter learn-csp run format:check
```

The screenshot baselines come from CI, as `AGENTS.md` describes under "Screenshot baselines".

## Structure

```
src/
  csp/          Pure CSP logic, no React. Follows CSP Level 3 (§ references in the code).
    policy.ts       Parsing a serialized policy; delivery, disposition and directive lookup
    diagnose.ts     The notes shown under the editor
    directives.ts   Known directives and their fallback lists
    expression.ts   Source expressions and keywords
    match.ts        URL matching against source expressions, with a trace
    evaluate.ts     Effective directive and allow/block decision
    report.ts       Violation reports (report-to and report-uri formats)
    page.ts         Checking every resource of a page, outcome and summary
    sample.ts       The sample page and the example policies
    attack.ts       The attack sequence: one injected script under three policies
    highlight.ts    Token colouring for policies
  components/   Playground and its rows, attack sequence, source matcher, own-policy display, code and policy blocks, notes, sections, table of contents
  content/      The page text, one file per group of sections
  theme/        Light and dark theme with a manual switch
  styles/       Design tokens and base styles
  sections.ts   Section ids, titles and numbers
  App.tsx       Page layout
  main.tsx      Entry point, font imports
```

## The page's own policy

`vite.config.ts` adds a `<meta http-equiv="Content-Security-Policy">` to the production build,
with the hash of the inline theme script, and enables Trusted Types. The dev server runs
without a policy because Vite injects inline scripts for hot reload.
`tests/visual/own-policy.spec.ts` checks the built page for violations. It lives in the visual
project because only that project serves the production build. It needs no screenshots, so it
can run outside Docker:

```sh
VISUAL_TESTS=1 corepack pnpm --filter learn-csp exec playwright test --project=visual own-policy
```
