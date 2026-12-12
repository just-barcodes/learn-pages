# learn-pages

Interactive learning pages, one technical topic each, in one repository.

## Pages

Each page lives in `pages/<name>/` and is served at `/<name>/`. The landing page at `/` is generated from each page's `page.json`.

## Layout

```
pages/<name>/        one pnpm workspace per page, with its own styling and identity
site/                landing page generator and assembly of the deployable output
docs/page-rules.md   the twelve rules for every page
AGENTS.md            instructions for agents
.github/             CI, deploy and Dependabot for the whole repository
```

## Development

Requires Node.js 22.18 or newer. pnpm is pinned in `package.json` and runs through Corepack, without a global install.

```sh
corepack pnpm install
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm format:check
corepack pnpm test
corepack pnpm test:e2e     # Playwright; needs browsers, see below
corepack pnpm build        # builds every page and assembles dist/
```

To work on one page, use its package name from `pages/<name>/package.json`:

```sh
corepack pnpm --filter <package name> run dev
```

Install the Playwright browser once per workspace that has end-to-end tests (every page and `site/`):

```sh
corepack pnpm --dir pages/<name> exec playwright install chromium
corepack pnpm --dir site exec playwright install chromium
```

## Deployment

A push to `main` runs the checks, builds every page and deploys `dist/` with GitHub Pages from Actions.

Dependabot updates merge on their own once CI passes: every minor and patch update, majors of GitHub Actions except the deploy-path ones, and majors of the dev and test tools on the auto-merge list in `.github/workflows/dependabot-auto-merge.yml`. Security updates follow the same rule. After merging, that workflow starts Deploy itself, because a merge made with `GITHUB_TOKEN` does not trigger the push event. Everything else, and any allowed update whose CI fails, is held for review with the `needs-review` label and a comment; a manual merge deploys through the normal push.

## Rules

Every page follows [docs/page-rules.md](docs/page-rules.md).
