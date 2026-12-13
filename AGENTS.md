# Instructions for agents

## Layout

- `pages/<name>/`: one pnpm workspace per learning page. Each page has its own dependencies, tooling, styling and identity. The folder name is the URL path (`/<name>/`).
- `pages/<name>/page.json`: page metadata (`title`, `summary`, `audience`). The landing page is generated from it. `drafts` is reserved and cannot be a page name. Folder names use letters, digits, `-` and `_` only, starting with a letter or digit.
- `site/`: generator for the landing page, the script that assembles the deployable `dist/`, the preview build of one pull request (`build-preview.ts`, run by the Preview workflow) and the merge of previews into `dist/` (`add-previews.ts`, run by Deploy).
- `pages/<name>/tests/visual/visual.spec.ts` (and `site/tests/visual/`): full-page screenshots in light and dark, compared with the baselines in `tests/visual/__screenshots__/`. They must cover all content shown without interaction: a page that scrolls as one document takes one full-page screenshot (see `learn-llm-agents`), a page that shows one section at a time takes one per section (see `learn-cors`), and a page that scrolls inside panels adds one taken with the viewport grown until no scroll container overflows (see `learn-apache-iceberg`). Content clipped by `overflow: hidden` is not measured. Content reached by interaction is covered by the e2e tests. To catch styling regressions in overlays and verdict panels, `learn-apache-iceberg` and `learn-delta-lake` also screenshot an open modal and `learn-cors` a blocked playground verdict (decided 2026-12-13). A new page copies the spec of the page whose layout it shares.
- `pages/<name>/tests/e2e/smoke.spec.ts` (and `site/tests/e2e/smoke.spec.ts`): the browser smoke test, run in light and dark. A new page copies it, `tests/visual/visual.spec.ts`, its `playwright.config.ts`, the `test:e2e` and `test:visual` scripts and the `@playwright/test` and `@types/node` devDependencies, makes its tsconfig typecheck `tests/` and `playwright.config.ts` (Node types only where needed, never for `src/`), and changes `HEADING`.
- `docs/page-rules.md`: the twelve rules every page must follow. Read them before changing a page.
- `.github/`: one CI workflow, one deploy workflow, one preview workflow that builds a pull request's preview and starts the deploy, one Dependabot auto-merge workflow, one Dependabot config for the whole repository.

## Commands

Run from the repository root. pnpm is pinned in `packageManager`; run it through Corepack (`corepack pnpm ...`). Do not install anything globally.

- `corepack pnpm install`: install every workspace.
- `corepack pnpm typecheck`, `lint`, `format:check`, `test`, `test:e2e`: run that check in every workspace that defines it.
- Before the first `test:e2e`, install Chromium once per workspace: `corepack pnpm --dir <workspace> exec playwright install chromium` (see README.md).
- `corepack pnpm test:visual`: the screenshot comparison. Run it only in the Playwright Docker image that CI uses: screenshots taken elsewhere differ in fonts and rendering.
- `corepack pnpm build`: build every workspace, then assemble `dist/` (landing page at the root, each page in `dist/<name>/`).
- `corepack pnpm --filter <package name> run <script>`: run one script in one workspace, for example `dev`.

## Previews

`main` is the live site. A page change is reviewed on a preview before it merges.

1. Open a pull request from a branch of this repository and add the label `preview`. Forks and Dependabot get no preview.
2. Every page the pull request adds or changes under `pages/` is deployed to `/drafts/<name>/`. A deleted page gets no preview. If another open preview pull request already has that folder, this one gets `/drafts/<name>-pr<N>/`; between two new ones, the lower number gets the plain name. The URL stays the same while the pull request is open, unless the folder record cannot be read (see below).
3. Review at `https://learn.rupprechter.ch/drafts/<name>/?v=<short sha>`. The query string bypasses the browser's HTML cache (observed: `cache-control: max-age=600` on HTML). `/drafts/` lists the previews with their pull request, head sha and link. A preview that fails to build is listed as broken. A pull request whose build has not finished yet appears after its first build.
4. Check what is deployed with `<meta name="build" content="<commit sha>">` in every generated HTML page: the pull request head for a preview, `main` for everything else.
5. Give feedback on the pull request. Merging publishes the page at `/<name>/`.

How it runs: the Preview workflow builds the pull request's changed pages in a pull request run (read-only token, no cache) and uploads them as an artifact, then starts Deploy on `main`. Deploy runs no pull request code. It builds `main`, downloads each open preview's artifact as untrusted data, checks it and adds it under `/drafts/`. A bad preview is listed as broken and never stops the live deploy. A pull request without a usable artifact keeps its folder name, listed as broken; the folder serves nothing (or the live stub) until the next build. Artifacts expire after 90 days; push to the pull request to rebuild. Only the newest artifact of the pull request head is tried. A preview over 100 MB unpacked, or past 500 MB for all previews together, is not used, and the preview step stops starting downloads so that it ends within 8 minutes.

Folders are recorded in the deployed `drafts/previews.json`. Deploy reads it when a preview pull request is open. If the read fails or the record does not validate, Deploy still deploys `main` and gives the open previews new folders as if none existed, so their URLs may move. A pull request without a usable build is not listed until it builds again. It prints a warning in the Deploy log and at the top of `/drafts/`; the next deploy reads the new record. Changing the `Preview` fields must keep the deployed record readable. Changing the `report.json` format of the artifact breaks open previews until their pull requests are pushed again.

Every HTML page under `/drafts/` is `noindex`, and `robots.txt` disallows the folder. For a live page without a working preview, `/drafts/<name>/` forwards to `/<name>/`.

The build fails if a live page ships a non-HTML file, other than a favicon, whose name is not content-hashed, or if its HTML references one or uses an absolute local path. Assets are cached for hours, so only hashed names are safe. Import images and data from code so Vite hashes them; keep them out of `public/`. In a preview, the same problem marks the preview broken.

## Screenshot baselines

CI compares every page and the landing page with the committed baselines, in light and dark, inside the official Playwright Docker image of the `@playwright/test` version in `pnpm-lock.yaml`. Page screenshots come from the production build (`vite preview`). CI runs the comparison twice. A failure uploads the expected, actual and diff images as the `visual-test-results` artifact. Every workspace must use the same `@playwright/test` version, because there is one image; upgrade it in all workspaces at once.

When a change is meant to alter how a page looks (a page PR, a new page, or a dependency update that changes rendering), update the baselines deliberately:

1. Add the `preview` label to the pull request, then push a commit (`git commit --allow-empty` works). Adding a label alone does not start CI, and a re-run does not see a label added after its push. The run regenerates the baselines in the same image, uploads them as the `visual-baselines` artifact, and fails while a regenerated baseline differs from the committed one.
2. Download the artifact into an empty directory outside the repository (`gh run download <run-id> -n visual-baselines -D <dir>`). It keeps the repository paths (`pages/<name>/tests/visual/__screenshots__/`, `site/tests/visual/__screenshots__/`). Copy only the `.png` files under those paths into the repository; do not unpack the artifact over the working copy, because the pull request's own code builds it. Use `git diff` and `git status` to find the changed and new images, and look at each one.
3. Commit them and push. The run passes when the committed baselines match, with or without the label.

The same label also starts a preview deploy (see Previews); a Dependabot pull request gets none. Removing the label also takes the preview down, so keep it while the preview is needed.

On a Dependabot pull request, auto-merge stops once someone else pushes to it, so merge it by hand after step 3. A Playwright update comes in its own pull request; if it changes the screenshots, CI holds it until its baselines are updated this way.

Never commit baselines taken outside that image.

## Rules of work

- Follow `docs/page-rules.md`.
- Move first, improve later. Until the migration to this repository is finished, change no page content or styling. A visible difference from the live page is a bug.
- Pages keep their own look. Do not make pages look alike.
- Every page uses a relative base path (`base: "./"` in its Vite config). Never hardcode the URL path a page is served from.
- Add a dependency to the `package.json` of the workspace that imports it. pnpm does not allow undeclared dependencies.
- All checks must pass before merge.
