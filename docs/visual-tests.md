# Visual tests

## What the screenshots cover

`pages/<name>/tests/visual/visual.spec.ts` (and `site/tests/visual/`) take full-page screenshots in light and dark and compare them with the baselines in `tests/visual/__screenshots__/`. They must cover all content shown without interaction:

- A page that scrolls as one document takes one full-page screenshot (see `learn-llm-agents`).
- A page that shows one section at a time takes one per section (see `learn-cors`).
- A page that scrolls inside panels adds one taken with the viewport grown until no scroll container overflows (see `learn-apache-iceberg`).

Content clipped by `overflow: hidden` is not measured. Content reached by interaction is covered by the e2e tests. To catch styling regressions in overlays and verdict panels, `learn-apache-iceberg` and `learn-delta-lake` also screenshot an open modal and `learn-cors` a blocked playground verdict (decided 2026-12-13). A page with its own phone layout (`learn-apache-iceberg`, `learn-delta-lake`) also takes one full-page screenshot at 390 by 844 in each theme. Growing that viewport would switch back to the desktop layout, so what its sideways-scrolling boxes hide is covered by the phone e2e tests (decided 2026-12-14). A new page copies the spec of the page whose layout it shares, with `tests/viewports.ts` when the spec imports it.

## Screenshot baselines

CI compares every page and the landing page with the committed baselines, in light and dark, inside the official Playwright Docker image of the `@playwright/test` version in `pnpm-lock.yaml`. Page screenshots come from the production build (`vite preview`). CI runs the comparison twice. A failure uploads the expected, actual and diff images as the `visual-test-results` artifact. Every workspace must use the same `@playwright/test` version, because there is one image; upgrade it in all workspaces at once.

When a change is meant to alter how a page looks (a page PR, a new page, or a dependency update that changes rendering), update the baselines deliberately:

1. Add the `preview` label to the pull request, then push a commit (`git commit --allow-empty` works). Adding a label alone does not start CI, and a re-run does not see a label added after its push. The run regenerates the baselines in the same image, uploads them as the `visual-baselines` artifact, and fails while a regenerated baseline differs from the committed one.
2. Download the artifact into an empty directory outside the repository (`gh run download <run-id> -n visual-baselines -D <dir>`). It keeps the repository paths (`pages/<name>/tests/visual/__screenshots__/`, `site/tests/visual/__screenshots__/`). Copy only the `.png` files under those paths into the repository; do not unpack the artifact over the working copy, because the pull request's own code builds it. Use `git diff` and `git status` to find the changed and new images, and look at each one.
3. Commit them and push. The run passes when the committed baselines match, with or without the label.

The same label also starts a preview deploy (see [previews.md](previews.md)); a Dependabot pull request gets none. Removing the label also takes the preview down, so keep it while the preview is needed.

On a Dependabot pull request, auto-merge stops once someone else pushes to it, so merge it by hand after step 3. A Playwright update comes in its own pull request; if it changes the screenshots, CI holds it until its baselines are updated this way.

Never commit baselines taken outside that image.
