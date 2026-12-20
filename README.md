# learn-pages

Interactive learning pages, one technical topic each, in one repository.

## Pages

Each page lives in `pages/<name>/` and is served at `/<name>/`. The root `/` forwards to [rupprechter.ch/learnings](https://rupprechter.ch/learnings/), the list of learning topics.

### Previews

`main` is the live site. To review a new page or a change before it is public:

1. Open a pull request from a branch of this repository and add the label `preview`.
2. Review at `https://learn.rupprechter.ch/drafts/<name>/?v=<short sha>`. The query string bypasses the browser's HTML cache. [`/drafts/`](https://learn.rupprechter.ch/drafts/) lists the previews, including broken ones. If another preview pull request already has the page, this one is at `/drafts/<name>-pr<N>/`.
3. Check the deployed commit with `<meta name="build" content="<commit sha>">`, present in every generated HTML page.
4. Give feedback on the pull request. Merging publishes the page.

Previews are `noindex` and disallowed in `robots.txt`. Details: [docs/previews.md](docs/previews.md).

## Layout

```
pages/<name>/        one pnpm workspace per page, with its own styling and identity
site/                forwarding root page, assembly of the deployable output, preview build and merge
docs/page-rules.md   the thirteen rules for every page
docs/                brief template, previews, visual tests
AGENTS.md            instructions for agents
.github/             CI, deploy, preview and Dependabot for the whole repository
```

## Development

Requires Node.js 22.18 or newer. pnpm is pinned in `package.json` and runs through Corepack, without a global install.

```sh
corepack pnpm install
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm format:check   # corepack pnpm format writes the fixes
corepack pnpm test
corepack pnpm test:e2e     # Playwright; needs browsers, see below
corepack pnpm test:visual  # screenshot comparison; CI runs it in the Playwright Docker image, see docs/visual-tests.md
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

A push to `main` runs the checks, builds every page and deploys `dist/` with GitHub Pages from Actions. The same deploy adds the previews of open pull requests labeled `preview` under `/drafts/`. The Preview workflow builds each preview in its pull request run and starts the deploy when such a pull request changes, closes without merging or loses the label; a merge deploys through the push to `main`. Deploy runs no pull request code.

The build fails if a page ships a file, other than a favicon, whose name is not content-hashed, or if its HTML references one or uses an absolute local path. Assets are cached for hours, so only hashed names are safe.

Dependabot updates merge on their own once CI passes: every minor and patch update, majors of GitHub Actions except the deploy-path ones, and majors of the dev and test tools on the auto-merge list in `.github/workflows/dependabot-auto-merge.yml`. Security updates follow the same rule. After merging, that workflow starts Deploy itself, because a merge made with `GITHUB_TOKEN` does not trigger the push event. Everything else, and any allowed update whose CI fails, is held for review with the `needs-review` label and a comment; a manual merge deploys through the normal push.

## Rules

Every page follows [docs/page-rules.md](docs/page-rules.md).
