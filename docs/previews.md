# Previews

`main` is the live site. A page change is reviewed on a preview before it merges.

1. Open a pull request from a branch of this repository and add the label `preview`. Forks and Dependabot get no preview.
2. Every page the pull request adds or changes under `pages/` is deployed to `/drafts/<name>/`. A deleted page gets no preview. If another open preview pull request already has that folder, this one gets `/drafts/<name>-pr<N>/`; between two new ones, the lower number gets the plain name. The URL stays the same while the pull request is open, unless the folder record cannot be read (see below).
3. Review at `https://learn.rupprechter.ch/drafts/<name>/?v=<short sha>`. The query string bypasses the browser's HTML cache (observed: `cache-control: max-age=600` on HTML). `/drafts/` lists the previews with their pull request, head sha, link and last update: the time the Preview workflow uploaded the build of that head (the artifact's `created_at`, in UTC). A preview recorded before that column existed shows a dash until a deploy finds its build. A preview that fails to build is listed as broken. A pull request whose build has not finished yet appears after its first build.
4. Check what is deployed with `<meta name="build" content="<commit sha>">` in every generated HTML page: the pull request head for a preview, `main` for everything else.
5. Give feedback on the pull request. Merging publishes the page at `/<name>/`.

## How it runs

The Preview workflow builds the pull request's changed pages in a pull request run (read-only token, no cache) and uploads them as an artifact, then starts Deploy on `main`. Deploy runs no pull request code. It builds `main`, downloads each open preview's artifact as untrusted data, checks it and adds it under `/drafts/`. A bad preview is listed as broken and never stops the live deploy. A pull request without a usable artifact keeps its folder name, listed as broken; the folder serves nothing (or the live stub) until the next build. Artifacts expire after 90 days; push to the pull request to rebuild. Only the newest artifact of the pull request head is tried. A preview over 100 MB unpacked, or past 500 MB for all previews together, is not used, and the preview step stops starting downloads so that it ends within 8 minutes.

Folders are recorded in the deployed `drafts/previews.json`. Deploy reads it when a preview pull request is open. If the read fails or the record does not validate, Deploy still deploys `main` and gives the open previews new folders as if none existed, so their URLs may move. A pull request without a usable build is not listed until it builds again. It prints a warning in the Deploy log and at the top of `/drafts/`; the next deploy reads the new record. Changing the `Preview` fields must keep the deployed record readable. Changing the `report.json` format of the artifact breaks open previews until their pull requests are pushed again.

Every HTML page under `/drafts/` is `noindex`, and `robots.txt` disallows the folder. For a live page without a working preview, `/drafts/<name>/` forwards to `/<name>/`.

## Hashed asset names

The build fails if a live page ships a non-HTML file, other than a favicon, whose name is not content-hashed, or if its HTML references one or uses an absolute local path. Assets are cached for hours, so only hashed names are safe. Import images and data from code so Vite hashes them; keep them out of `public/`, except `favicon.svg`. In a preview, the same problem marks the preview broken.
