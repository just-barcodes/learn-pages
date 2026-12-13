# Instructions for agents

## Purpose

These pages exist so that a reader understands a topic, not so that content exists. The reader is an experienced developer. A page succeeds when they can explain the mechanism, predict behaviour, and apply it to a real problem. It does not succeed by covering more ground.

- Every page has a short list of learning goals ("after this page you can …"). Every section and every interaction serves at least one goal. Anything that serves none is cut.
- Explain why and how it works before listing what exists. Prefer one well-chosen example worked through over ten mentioned.
- Signs of content creation, all to be avoided: padding, rewording the docs, exhaustive option lists, decorative interactivity, breadth over depth, sections that would read the same on any blog.
- When in doubt, ask whether a section helps the reader understand. If it doesn't, leave it out.

## Order of work for a new page or a large rework

Do each step only after Sam has approved the one before.

1. **Questions.** Ask Sam; do not guess. For example: Why this topic now? What have you used it for? Explain the mechanism in two sentences as you understand it today. Which parts feel fuzzy? What should you be able to do afterwards? How deep: working knowledge, or ready to debug and teach? What should the page leave out? Write the brief from the answers, then commit and push it to the private repository (see Learning brief).
2. **Outline.** The learning path from the mental model to the sections, each section with the goal it serves, plus 2 or 3 interaction ideas with what each teaches.
3. **Mockups.** Create `pages/<name>/` with `page.json` and a minimal Vite app that shows 2 or 3 rough visual directions and the page flow, for example one route or tab per direction. Open it as a preview pull request under `/drafts/` (see [docs/previews.md](docs/previews.md)). Run the mockup checks of the motivation pass ([docs/design-guide.md](docs/design-guide.md#before-showing-mockups)) on each direction before opening it. Sam picks one or mixes them. The build pull request replaces the mockup app with the chosen direction. Never merge the mockups: merging publishes the page. For a large rework, the mockups replace the existing app only on the pull request branch.
4. **Build.** Only after Sam has approved steps 1 to 3. Run the motivation pass ([docs/design-guide.md](docs/design-guide.md#motivation-pass)) and the learning check (see Learning check before merge) before asking Sam to review the preview.

## Learning brief

Each page has a brief at `<name>.md` (the page folder name) in the root of the private repository `just-barcodes/learn-briefs`, written from Sam's answers in step 1 before any code. Clone that repository outside this one. The brief stays there after the page exists; the page does not link to it. The pages published before 2026-12-13 have no brief yet (see the note on rule 13 in [docs/page-rules.md](docs/page-rules.md)). Start from the template in [docs/brief-template.md](docs/brief-template.md). It holds:

- **Why this topic now:** the real problem or project behind it.
- **What the reader already knows,** including suspected misconceptions.
- **Goals:** the target level as 3 to 6 concrete "after this page you can …" goals.
- **Scope:** what is in and what is out.
- **Sources:** trusted sources to verify against.
- **How understanding is checked:** per goal, one question or prediction exercise.

This repository is public. The page states its scope, sources and goals (rules 2, 3 and 13), and the pull request body maps each goal to the section and the interaction that teach it. Suspected misconceptions may shape the pitfalls section (rule 9), written as general mistakes about the topic, not as what Sam believes. Nothing else from a brief goes into this repository or anywhere public on GitHub: not the brief itself, why this topic now, what the reader already knows, or the questions from "How understanding is checked". That covers commits, pull request bodies and comments, and issues.

## Learning check before merge

For a new page or a large rework, before the built page (step 4) goes to Sam, a reviewer that has not seen the brief reads the page as the target reader. Give the reviewer the page and the questions and exercises from the brief's "How understanding is checked", nothing else. Read them from the private repository and pass them in the prompt (see Learning brief for what stays private). The reviewer answers them and reports which of the goals stated on the page it does not actually teach and which sections serve no goal. Fix what it finds before asking Sam to review.

The pull request body maps each goal to the section and the interaction that teach it.

## Layout

- `pages/<name>/`: one pnpm workspace per learning page. Each page has its own dependencies, tooling, styling and identity. The folder name is the URL path (`/<name>/`).
- `pages/<name>/page.json`: page metadata (`title`, `summary`, `audience`). The landing page is generated from it. `drafts` is reserved and cannot be a page name. Folder names use letters, digits, `-` and `_` only, starting with a letter or digit.
- `site/`: generator for the landing page, the script that assembles the deployable `dist/`, the preview build of one pull request (`build-preview.ts`, run by the Preview workflow) and the merge of previews into `dist/` (`add-previews.ts`, run by Deploy).
- `pages/<name>/tests/visual/visual.spec.ts` (and `site/tests/visual/`): full-page screenshots in light and dark, compared with the baselines in `tests/visual/__screenshots__/`. They must cover all content shown without interaction; [docs/visual-tests.md](docs/visual-tests.md) says how, per layout.
- `pages/<name>/tests/e2e/smoke.spec.ts` (and `site/tests/e2e/smoke.spec.ts`): the browser smoke test, run in light and dark. A new page copies it, `tests/visual/visual.spec.ts`, its `playwright.config.ts`, the `test:e2e` and `test:visual` scripts and the `@playwright/test` and `@types/node` devDependencies, makes its tsconfig typecheck `tests/` and `playwright.config.ts` (Node types only where needed, never for `src/`), and changes `HEADING`.
- `pages/<name>/public/favicon.svg`: the site favicon, a copy of `site/favicon.svg`, linked from `index.html` with `<link rel="icon" type="image/svg+xml" href="./favicon.svg" />`. A new page copies the file and adds the link. `pnpm build` fails if an HTML file it assembles into `dist/` lacks a working icon link, and a test fails if a copy differs from `site/favicon.svg`.
- `docs/page-rules.md`: the thirteen rules every page must follow. Read them before changing a page.
- `docs/design-guide.md`: good design for a learning page, the smells to avoid, and the motivation pass. Read it before mockups and before every preview.
- `docs/brief-template.md`, `docs/previews.md`, `docs/visual-tests.md`: the brief template, how previews work, and what the screenshots cover and how to update their baselines.
- `.github/`: one CI workflow, one deploy workflow, one preview workflow that builds a pull request's preview and starts the deploy, one Dependabot auto-merge workflow, one Dependabot config for the whole repository.

## Commands

Run from the repository root. pnpm is pinned in `packageManager`; run it through Corepack (`corepack pnpm ...`). Do not install anything globally.

- `corepack pnpm install`: install every workspace.
- `corepack pnpm typecheck`, `lint`, `format:check`, `test`, `test:e2e`: run that check in every workspace that defines it.
- Every workspace, a new page included, defines `typecheck`, `lint` (oxlint), `format` (Prettier, writes) and `format:check` (Prettier, checks only), with its own `.oxlintrc.json` and `.prettierrc.json`.
- Before the first `test:e2e`, install Chromium once per workspace: `corepack pnpm --dir <workspace> exec playwright install chromium` (see README.md).
- `corepack pnpm test:visual`: the screenshot comparison. Run it only in the Playwright Docker image that CI uses: screenshots taken elsewhere differ in fonts and rendering.
- `corepack pnpm build`: build every workspace, then assemble `dist/` (landing page at the root, each page in `dist/<name>/`).
- `corepack pnpm --filter <package name> run <script>`: run one script in one workspace, for example `dev`.

## Previews

`main` is the live site. A page change is reviewed on a preview under `/drafts/<name>/` before it merges: open a pull request from a branch of this repository and add the label `preview`. [docs/previews.md](docs/previews.md) has the review steps, how Deploy builds and checks previews, and why a live page may only ship content-hashed asset names.

## Screenshot baselines

CI compares every page and the landing page with committed baselines, in light and dark, inside the Playwright Docker image. When a change is meant to alter how a page looks, regenerate the baselines in CI and commit them as [docs/visual-tests.md](docs/visual-tests.md) describes. Never commit baselines taken outside that image.

## Rules of work

- Follow `docs/page-rules.md`.
- Content and styling changes to existing pages go through a preview pull request and Sam's review. Dependency updates follow rule 12.
- Import images and data from code so Vite hashes them; keep them out of `public/`, except `favicon.svg` (see [docs/previews.md](docs/previews.md)).
- Every workspace uses the same `@playwright/test` version; upgrade it in all workspaces at once (see [docs/visual-tests.md](docs/visual-tests.md)).
- Pages keep their own look. Do not make pages look alike.
- Every page uses a relative base path (`base: "./"` in its Vite config). Never hardcode the URL path a page is served from.
- Add a dependency to the `package.json` of the workspace that imports it. pnpm does not allow undeclared dependencies.
- All checks must pass before merge.
