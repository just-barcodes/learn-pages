# Instructions for agents

## Layout

- `pages/<name>/`: one pnpm workspace per learning page. Each page has its own dependencies, tooling, styling and identity. The folder name is the URL path (`/<name>/`).
- `pages/<name>/page.json`: page metadata (`title`, `summary`, `audience`, `status`: `live` or `draft`). The landing page is generated from it.
- `site/`: generator for the landing page and the script that assembles the deployable `dist/`.
- `pages/<name>/tests/e2e/smoke.spec.ts` (and `site/tests/e2e/smoke.spec.ts`): the browser smoke test, run in light and dark. A new page copies it, its `playwright.config.ts`, the `test:e2e` script and the `@playwright/test` and `@types/node` devDependencies, makes its tsconfig typecheck `tests/` and `playwright.config.ts` (Node types only where needed, never for `src/`), and changes `HEADING`.
- `docs/page-rules.md`: the twelve rules every page must follow. Read them before changing a page.
- `.github/`: one CI workflow, one deploy workflow, one Dependabot auto-merge workflow, one Dependabot config for the whole repository.

## Commands

Run from the repository root. pnpm is pinned in `packageManager`; run it through Corepack (`corepack pnpm ...`). Do not install anything globally.

- `corepack pnpm install`: install every workspace.
- `corepack pnpm typecheck`, `lint`, `format:check`, `test`, `test:e2e`: run that check in every workspace that defines it.
- Before the first `test:e2e`, install Chromium once per workspace: `corepack pnpm --dir <workspace> exec playwright install chromium` (see README.md).
- `corepack pnpm build`: build every workspace, then assemble `dist/` (landing page at the root, each page in `dist/<name>/`).
- `corepack pnpm --filter <package name> run <script>`: run one script in one workspace, for example `dev`.

## Rules of work

- Follow `docs/page-rules.md`.
- Move first, improve later. Until the migration to this repository is finished, change no page content or styling. A visible difference from the live page is a bug.
- Pages keep their own look. Do not make pages look alike.
- Every page uses a relative base path (`base: "./"` in its Vite config). Never hardcode the URL path a page is served from.
- Add a dependency to the `package.json` of the workspace that imports it. pnpm does not allow undeclared dependencies.
- All checks must pass before merge.
